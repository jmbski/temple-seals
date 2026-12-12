from typing import Any, Literal


from pydantic import BaseModel, Field, ConfigDict
from pydantic.alias_generators import to_camel


class CommonModel(BaseModel):
    model_config = ConfigDict(
        from_attributes=True,
        alias_generator=to_camel,
        populate_by_name=True,
    )


RingId = Literal["outer", "middle", "inner"]


class RingState(CommonModel):
    # Sector positions on the 12-sector orrery (0 = North)
    outer: int = Field(3, ge=0, le=11)
    middle: int = Field(2, ge=0, le=11)
    inner: int = Field(4, ge=0, le=11)
    damper_outer: int = Field(5, ge=0, le=11)
    damper_middle: int = Field(5, ge=0, le=11)
    damper_inner: int = Field(2, ge=0, le=11)
    governor_tripped: RingId | None = None
    last_rotated_ring: RingId | None = None
    last_rotated_turn: int = Field(-1, ge=-1)


class PowerDiversionState(CommonModel):
    from_watcher: bool = False
    from_warden: bool = False


class DefenseDeploymentState(CommonModel):
    warden_gate_dropped: bool = False
    warden_gate_outcome: str | None = None
    sentinel_sealed: bool = False
    cataclysm_triggered: bool = False


class TempleState(CommonModel):
    """Canonical shared state across all connected clients."""

    watcher_grid: list[list[dict[str, Any]]] | None = None
    warden_rings: RingState = Field(default_factory=RingState)
    sentinel_grid: list[list[dict[str, Any]]] | None = None
    actions_per_turn: int = 2
    player_actions: dict[str, int] = Field(default_factory=dict)
    turn_number: int = 1
    power_diverted: PowerDiversionState = Field(default_factory=PowerDiversionState)
    defenses: DefenseDeploymentState = Field(default_factory=DefenseDeploymentState)
