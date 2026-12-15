from __future__ import annotations

import logging
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from diskcache import Index
from jbutils import jbutils
from platformdirs import user_state_path
from pydantic import ValidationError

from seals_backend import consts
from seals_backend.models import TempleState

# Keys inside a state slot
TEMPLE_STATE_KEY = "temple_state"
INVALID_STATE_KEY = "temple_state_invalid"
META_KEY = "meta"


class StateManager:
    """Persistent application state for one named slot.

    Each slot is its own diskcache ``Index`` under the platform state directory
    (``<user_state_path>/<name>``). The whole ``TempleState`` is stored as a single
    camelCase JSON-compatible snapshot, so it is always saved and restored atomically and
    has the same shape as the state the frontend sees (and as an exported JSON file).
    """

    def __init__(
        self, name: str = consts.DEFAULT_STATE_NAME, state_dir: Path | None = None
    ) -> None:
        """Opens (creating if needed) the state slot called `name`.

        Args:
            name: Slot name; selects the sub-directory the slot lives in.
            state_dir: Parent directory for slots. Defaults to the user state path.
        """
        base_dir = state_dir or user_state_path(consts.APP_NAME, ensure_exists=True)

        self.name = name
        self.path = Path(base_dir) / name
        self.logger = logging.getLogger(consts.APP_NAME)
        self._state = Index(str(self.path))

    # region Generic key/value access
    def get[T](self, key: str, default: T | None = None) -> Any | T:
        """Retrieve a value from persistent state.

        Args:
            key: State key.
            default: Value returned when the key does not exist.

        Returns:
            Stored value or the supplied default.
        """
        return self._state.get(key, default)

    def set(self, key: str, value: Any) -> None:
        """Persist a state value.

        Args:
            key: State key.
            value: Value to persist.
        """
        self._state[key] = value

    def delete(self, key: str) -> None:
        """Delete a state value.

        Args:
            key: State key to remove.
        """
        self._state.pop(key, None)  # type: ignore

    def contains(self, key: str) -> bool:
        """Determine whether a state key exists.

        Args:
            key: State key.

        Returns:
            True when the key exists.
        """
        return key in self._state

    # endregion Generic key/value access

    # region Temple state
    @property
    def has_temple_state(self) -> bool:
        """True when this slot already holds a saved TempleState."""
        return self.contains(TEMPLE_STATE_KEY)

    @property
    def meta(self) -> dict[str, Any]:
        """Where this slot's state came from (source file and import time), if known."""
        return self.get(META_KEY, {})

    def save_temple_state(self, state: TempleState) -> None:
        """Saves the full TempleState as one snapshot.

        Args:
            state: The current canonical state.
        """
        self.set(TEMPLE_STATE_KEY, state.model_dump(by_alias=True, mode="json"))

    def load_temple_state(self) -> TempleState | None:
        """Loads the saved TempleState.

        Returns:
            The saved state, or None if the slot is empty or the snapshot no longer validates.
            An invalid snapshot is copied to ``temple_state_invalid`` before anything can
            overwrite it, so a model change never silently destroys saved progress.
        """
        raw = self.get(TEMPLE_STATE_KEY)
        if raw is None:
            return None

        try:
            return TempleState.model_validate(raw)
        except ValidationError as exc:
            self.set(INVALID_STATE_KEY, raw)
            self.logger.error(
                "Saved state in slot '%s' no longer validates; kept a copy under '%s': %s",
                self.name,
                INVALID_STATE_KEY,
                exc,
            )
            return None

    def import_file(self, path: str | Path, force: bool = False) -> bool:
        """Seeds this slot from a state file (JSON/YAML, camelCase like the frontend's state).

        The file is only used when the slot has no saved state yet, so leaving the flag on
        across restarts will not clobber progress made since the import.

        Args:
            path: State file to import.
            force: Overwrite whatever the slot currently holds.

        Returns:
            True if the file was imported, False if the slot already had state (file untouched).

        Raises:
            FileNotFoundError: The file is needed but does not exist.
            pydantic.ValidationError: The file is not a valid TempleState.
        """
        if self.has_temple_state and not force:
            return False

        file_path = Path(path).expanduser()
        if not file_path.is_file():
            raise FileNotFoundError(f"State file not found: {file_path}")

        data = jbutils.read_file(file_path, cast=dict)
        state = TempleState.model_validate(data)  # validate before replacing anything

        self.save_temple_state(state)
        self.set(
            META_KEY,
            {
                "source": str(file_path.resolve()),
                "imported_at": datetime.now(UTC).isoformat(),
            },
        )
        return True

    # endregion Temple state
