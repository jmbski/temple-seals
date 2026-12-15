from __future__ import annotations

import argparse
import json
import logging
import os
import traceback
from dataclasses import dataclass, field
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Any

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from platformdirs import user_state_path

from seals_backend import consts
from seals_backend.state import StateManager
from seals_backend.models import (
    DefenseDeploymentState,
    RingState,
    TempleState,
)


@dataclass
class ServerConfig:
    """Configuration parameters for running the Temple WebSocket server."""

    app_name: str = "temple-seals"
    host: str = "0.0.0.0"
    port: int = 5050
    uds: str | None = None  # Optional Unix domain socket path for Nginx/Supervisord
    log_dir: Path = field(default_factory=lambda: Path("/var/log/temple-seals"))
    log_level: int = logging.INFO
    reload: bool = False
    state_name: str = consts.DEFAULT_STATE_NAME  # Persistent state slot
    state_file: Path | None = None  # Optional file used to seed an empty slot
    force_from_file: bool = False  # Re-import state_file even if the slot has state

    def __post_init__(self) -> None:
        if self.state_file is None and self.state_name != consts.DEFAULT_STATE_NAME:
            state_file = user_state_path(
                f"{consts.APP_NAME}/{self.state_name}.json"
            )
            if state_file.exists():
                self.state_file = state_file


def setup_logging(config: ServerConfig) -> logging.Logger:
    """Configures console and rotating file logging compatible with Supervisord and Uvicorn.

    Args:
        config: ServerConfig containing app_name, log_dir, and log_level.

    Returns:
        Configured Logger instance for the application.
    """
    logger = logging.getLogger(config.app_name)
    logger.setLevel(config.log_level)
    logger.propagate = False

    if logger.handlers:
        return logger

    formatter = logging.Formatter(
        fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(funcName)s:%(lineno)d | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    # Always attach stdout handler so Supervisord / terminal captures logs
    console_handler = logging.StreamHandler()
    console_handler.setFormatter(formatter)
    logger.addHandler(console_handler)

    # Attempt /var/log/<app_name>, falling back to local ./logs if running unprivileged in dev
    target_dir = config.log_dir
    try:
        target_dir.mkdir(parents=True, exist_ok=True)
        test_file = target_dir / ".write_test"
        test_file.touch(exist_ok=True)
        test_file.unlink()
    except PermissionError:
        target_dir = Path("./logs")
        target_dir.mkdir(parents=True, exist_ok=True)

    file_handler = RotatingFileHandler(
        filename=target_dir / f"{config.app_name}.log",
        maxBytes=5 * 1024 * 1024,  # 5 MB per file
        backupCount=5,
        encoding="utf-8",
    )
    file_handler.setFormatter(formatter)
    logger.addHandler(file_handler)

    # Route Uvicorn's internal loggers through the same handlers
    for uvicorn_logger_name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        uv_logger = logging.getLogger(uvicorn_logger_name)
        uv_logger.handlers = logger.handlers
        uv_logger.setLevel(config.log_level)
        uv_logger.propagate = False

    return logger


class ConnectionManager:
    """Manages active WebSocket connections and authoritative camelCase state broadcasts."""

    def __init__(
        self, logger: logging.Logger, state_manager: StateManager | None = None
    ) -> None:
        self.logger = logger
        self.state_manager = state_manager
        self.active_connections: dict[WebSocket, str] = {}
        self.state = self._restore_state()

    def _restore_state(self) -> TempleState:
        """Loads the persisted state for this slot, or starts fresh."""
        restored = (
            self.state_manager.load_temple_state() if self.state_manager else None
        )
        if restored is None:
            self.logger.info("No saved state to restore; starting a fresh temple")
            return TempleState()

        self.logger.info(
            "Restored state from slot '%s' (turn %d)",
            self.state_manager.name if self.state_manager else "?",
            restored.turn_number,
        )
        return restored

    def _persist(self) -> None:
        """Saves the current state; a disk problem is logged but never interrupts the game."""
        if self.state_manager is None:
            return
        try:
            self.state_manager.save_temple_state(self.state)
        except Exception as exc:
            self.logger.error(
                "Failed to persist state: %s\n%s", exc, traceback.format_exc()
            )

    async def connect(self, websocket: WebSocket, player_name: str) -> None:
        """Accepts a WebSocket connection, registers the player, and broadcasts full state."""
        await websocket.accept()
        self.active_connections[websocket] = player_name
        self.logger.info(
            "Client connected: player='%s' (active=%d)",
            player_name,
            len(self.active_connections),
        )

        if (
            player_name.lower() != "dm"
            and player_name not in self.state.player_actions
        ):
            self.state.player_actions[player_name] = self.state.actions_per_turn
            self.logger.info(
                "Initialized action pool for '%s': %d actions",
                player_name,
                self.state.actions_per_turn,
            )

        await self.broadcast_state()

    def disconnect(self, websocket: WebSocket) -> None:
        """Removes a disconnected socket from the active pool."""
        player_name = self.active_connections.pop(websocket, "Unknown")
        self.logger.info(
            "Client disconnected: player='%s' (active=%d)",
            player_name,
            len(self.active_connections),
        )

    async def broadcast_state(self) -> None:
        """Serializes TempleState with camelCase aliases and broadcasts to all clients."""
        # Every state mutation ends in a broadcast, so this is the single place we save
        self._persist()

        # by_alias=True is critical so CommonModel's to_camel emits camelCase keys for Angular
        serialized_state = self.state.model_dump(by_alias=True)
        payload = json.dumps({"type": "FULL_STATE", "state": serialized_state})

        stale_sockets: list[WebSocket] = []

        for connection, player in list(self.active_connections.items()):
            try:
                await connection.send_text(payload)
            except Exception as exc:
                self.logger.warning(
                    "Failed sending state to player='%s': %s", player, exc
                )
                stale_sockets.append(connection)

        for socket in stale_sockets:
            self.disconnect(socket)

    async def broadcast_event(self, payload: dict[str, Any]) -> None:
        """Broadcasts a one-off notification (e.g. toast) to every connected client."""
        text = json.dumps(payload)
        for connection, player in list(self.active_connections.items()):
            try:
                await connection.send_text(text)
            except Exception as exc:
                self.logger.warning(
                    "Failed sending event to player='%s': %s", player, exc
                )
                self.disconnect(connection)

    async def handle_message(self, websocket: WebSocket, raw_data: str) -> None:
        """Parses and applies incoming client state mutations and DM commands."""
        player_name = self.active_connections.get(websocket, "Unknown")
        message: dict[str, Any] = json.loads(raw_data)
        msg_type = message.get("type")

        self.logger.debug("Received '%s' from player='%s'", msg_type, player_name)

        if msg_type == "INIT_WATCHER_IF_EMPTY" and self.state.watcher_grid is None:
            self.state.watcher_grid = message["grid"]
            self.state.array_overloaded = bool(
                message.get("arrayOverloaded", False)
            )
            self.logger.info(
                "Seeded initial Watcher grid from player='%s'", player_name
            )
            await self.broadcast_state()
            return

        if (
            msg_type == "INIT_SENTINEL_IF_EMPTY"
            and self.state.sentinel_grid is None
        ):
            self.state.sentinel_grid = message["grid"]
            self.logger.info(
                "Seeded initial Sentinel grid from player='%s'", player_name
            )
            await self.broadcast_state()
            return

        if msg_type == "CONSUME_ACTION":
            if player_name.lower() != "dm":
                remaining = self.state.player_actions.get(player_name, 0)
                if remaining <= 0:
                    self.logger.info(
                        "Action denied for player='%s' (0 actions left)",
                        player_name,
                    )
                    await websocket.send_text(
                        json.dumps(
                            {
                                "type": "ACTION_DENIED",
                                "reason": "No actions remaining this turn.",
                            }
                        )
                    )
                    return
                self.state.player_actions[player_name] = remaining - 1
                self.logger.info(
                    "Player '%s' consumed 1 action (%d remaining)",
                    player_name,
                    remaining - 1,
                )
            await self.broadcast_state()
            return

        if msg_type == "UPDATE_WATCHER":
            self.state.watcher_grid = message["grid"]
            self.state.array_overloaded = bool(
                message.get("arrayOverloaded", False)
            )
            await self.broadcast_state()
            return

        if msg_type == "UPDATE_WARDEN":
            self.state.warden_rings = RingState.model_validate(message["rings"])
            await self.broadcast_state()
            return

        if msg_type == "UPDATE_SENTINEL":
            self.state.sentinel_grid = message["grid"]
            await self.broadcast_state()
            return

        if msg_type == "UPDATE_DEFENSES":
            raw_defenses = message.get("defenses") or {}
            self.state.defenses = DefenseDeploymentState.model_validate(
                raw_defenses
            )
            self.logger.info(
                "Defenses updated by '%s': %s", player_name, self.state.defenses
            )
            await self.broadcast_state()
            return

        # DM-only administrative commands
        if player_name.lower() == "dm":
            if msg_type == "DM_NEW_TURN":
                self.state.turn_number += 1
                for player in self.state.player_actions:
                    self.state.player_actions[player] = self.state.actions_per_turn
                self.logger.info(
                    "DM advanced to Turn %d; reset all player actions",
                    self.state.turn_number,
                )
                await self.broadcast_state()
                await self.broadcast_event(
                    {"type": "TURN_ADVANCED", "turn": self.state.turn_number}
                )

            elif msg_type == "DM_SET_ACTION_LIMIT":
                new_limit = max(0, int(message.get("limit", 2)))
                self.state.actions_per_turn = new_limit
                for player in self.state.player_actions:
                    self.state.player_actions[player] = new_limit
                self.logger.info("DM set action limit to %d", new_limit)
                await self.broadcast_state()

            elif msg_type == "DM_RESET_ALL":
                existing_players = list(self.state.player_actions.keys())
                limit = self.state.actions_per_turn
                self.state = TempleState(
                    actions_per_turn=limit,
                    player_actions={player: limit for player in existing_players},
                )
                self.logger.warning("DM performed hard reset of all temple puzzles")
                await self.broadcast_state()
        else:
            self.logger.warning(
                "Unhandled or unauthorized message '%s' from player='%s'",
                msg_type,
                player_name,
            )


class TempleWebSocketServer:
    """Encapsulates the FastAPI application, WebSocket routes, logging, and Uvicorn runner."""

    def __init__(self, config: ServerConfig | None = None) -> None:
        self.config = config or ServerConfig()
        self.logger = setup_logging(self.config)
        self.state_manager = self._open_state()
        self.manager = ConnectionManager(self.logger, self.state_manager)
        self.app = self._build_app()

    def _open_state(self) -> StateManager:
        """Opens the configured state slot, seeding it from a file when requested."""
        manager = StateManager(self.config.state_name)
        self.logger.info("Using state slot '%s' at %s", manager.name, manager.path)

        if self.config.state_file:
            if manager.import_file(
                self.config.state_file, self.config.force_from_file
            ):
                self.logger.warning(
                    "Imported state from %s into slot '%s'%s",
                    self.config.state_file,
                    manager.name,
                    " (forced)" if self.config.force_from_file else "",
                )
            else:
                self.logger.info(
                    "Slot '%s' already has saved state; ignoring %s (use --force-from-file to re-import)",
                    manager.name,
                    self.config.state_file,
                )
        return manager

    def _build_app(self) -> FastAPI:
        """Constructs and configures the FastAPI instance and routes."""
        api = FastAPI(title="Temple of the Three Seals Sync Server")

        api.add_middleware(
            CORSMiddleware,
            allow_origins=["*"],
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

        @api.get("/health")
        async def health_check() -> dict[str, Any]:
            return {
                "status": "ok",
                "active_connections": len(self.manager.active_connections),
                "turn": self.manager.state.turn_number,
            }

        @api.websocket("/ws/temple")
        async def temple_websocket(
            websocket: WebSocket, player: str = "Guest"
        ) -> None:
            await self.manager.connect(websocket, player)
            try:
                while True:
                    raw_text = await websocket.receive_text()
                    try:
                        await self.manager.handle_message(websocket, raw_text)
                    except (ValueError, KeyError, TypeError) as exc:
                        # Covers bad JSON, missing keys and pydantic ValidationError (a ValueError)
                        self.logger.warning(
                            "Ignoring malformed message from player='%s': %s",
                            player,
                            exc,
                        )
            except WebSocketDisconnect:
                self.manager.disconnect(websocket)
            except Exception as exc:
                # Explicitly log full traceback before closing so server errors are never silent
                self.logger.error(
                    "Unhandled WebSocket error for player='%s': %s\n%s",
                    player,
                    exc,
                    traceback.format_exc(),
                )
                self.manager.disconnect(websocket)

        return api

    def run(self) -> None:
        """Starts the Uvicorn server programmatically using TCP or Unix Domain Socket."""
        uvicorn_kwargs: dict[str, Any] = {
            "app": self.app,
            "log_config": None,  # Preserve our custom setup_logging handlers
            "ws_ping_interval": 20.0,
            "ws_ping_timeout": 20.0,
        }

        if self.config.uds:
            self.logger.info(
                "Starting %s on Unix socket: %s",
                self.config.app_name,
                self.config.uds,
            )
            uvicorn_kwargs["uds"] = self.config.uds
        else:
            self.logger.info(
                "Starting %s on %s:%d",
                self.config.app_name,
                self.config.host,
                self.config.port,
            )
            uvicorn_kwargs["host"] = self.config.host
            uvicorn_kwargs["port"] = self.config.port

        uvicorn.run(**uvicorn_kwargs)


def create_app() -> FastAPI:
    """Factory entry point if running via external ASGI/Gunicorn runner."""
    return TempleWebSocketServer().app


DEFAULT_SOCKET_DIR = Path(os.getenv("TEMPLE_SOCKET_DIR", "/home/magmek/run"))
DEFAULT_SOCKET_NAME = "temple-seals.sock"


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    """Parses command line arguments."""
    parser = argparse.ArgumentParser(
        description="Temple of the Three Seals sync server"
    )
    parser.add_argument(
        "--local",
        "-l",
        action="store_true",
        help="Run in local mode on a TCP port (default: bind a Unix socket for Nginx)",
    )
    parser.add_argument(
        "--port",
        "-p",
        type=int,
        default=int(os.getenv("TEMPLE_PORT", "5050")),
        help="TCP port, local mode only (default: $TEMPLE_PORT or 5050)",
    )
    parser.add_argument(
        "--socket-name",
        "-s",
        default=os.getenv("TEMPLE_SOCKET_NAME", DEFAULT_SOCKET_NAME),
        help=f"Socket file name inside {DEFAULT_SOCKET_DIR} (override the directory with $TEMPLE_SOCKET_DIR) (default: {DEFAULT_SOCKET_NAME})",
    )
    parser.add_argument(
        "--state-name",
        "-n",
        default=os.getenv("TEMPLE_STATE_NAME", consts.DEFAULT_STATE_NAME),
        help="Named state slot to persist to and restore from (default: $TEMPLE_STATE_NAME or "
        f"{consts.DEFAULT_STATE_NAME})",
    )
    parser.add_argument(
        "--state-file",
        "-f",
        type=Path,
        default=(
            Path(os.environ["TEMPLE_STATE_FILE"])
            if os.getenv("TEMPLE_STATE_FILE")
            else None
        ),
        help="State file (JSON/YAML) used to seed the slot if it has no saved state yet",
    )
    parser.add_argument(
        "--force-from-file",
        action="store_true",
        help="Re-import --state-file even if the slot already has saved state (overwrites it)",
    )
    return parser.parse_args(argv)


def prepare_socket(socket_path: Path) -> None:
    """Ensures the socket directory exists and clears a stale socket left by a crash."""
    socket_path.parent.mkdir(parents=True, exist_ok=True)
    if socket_path.is_socket():
        socket_path.unlink()


def main() -> None:
    """Main function"""
    args = parse_args()
    log_level = logging.DEBUG if os.getenv("TEMPLE_DEBUG") else logging.INFO

    common: dict[str, Any] = {
        "log_level": log_level,
        "state_name": args.state_name,
        "state_file": args.state_file,
        "force_from_file": args.force_from_file,
    }

    if args.local:
        server_config = ServerConfig(port=args.port, **common)
    else:
        socket_path = DEFAULT_SOCKET_DIR / args.socket_name
        prepare_socket(socket_path)
        server_config = ServerConfig(uds=str(socket_path), **common)

    server = TempleWebSocketServer(server_config)
    server.run()


if __name__ == "__main__":
    main()
