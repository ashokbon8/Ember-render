from datetime import date, timedelta
from typing import Annotated, Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
import re
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictInt,
    field_validator,
    model_validator,
)

TAGS = (
    "Falling Behind",
    "Missed Labs",
    "Disconnected",
    "Poor Sleep",
    "Exam Stress",
    "Withdrawing",
    "Friends",
    "Family",
    "Feeling Supported",
    "Small Win",
)
PATTERNS = (
    "behind|overwhelm|deadline",
    "(skipp|miss).*lab",
    "hostel|isola|alone|lonely|disconnect",
    "sleep|slept|insomnia",
    "exam|test|midterm",
    "withdraw|avoid",
    "friends?",
    "parent|family",
    "support|helped",
    "proud|small win|managed",
)
DANGER = re.compile(
    r"\b(suicid\w*|kill (?:myself|someone|him|her|them)|end (?:my (?:own )?life|it all)|hurt (?:myself|someone|others)|harm (?:myself|someone|others)|self[ -]?harm\w*|want to die|don'?t want to (?:live|be alive)|(?:not|un)safe|in (?:immediate )?danger|overdos\w*|can'?t (?:keep myself|stay) safe|take my (?:own )?life|cut myself)\b",
    re.I,
)


def danger(s):
    return bool(DANGER.search(" ".join((s or "").replace("’", "'").split())))


class Contract(BaseModel):
    model_config = ConfigDict(
        extra="forbid", allow_inf_nan=False, hide_input_in_errors=True
    )


class Profile(Contract):
    preferred_name: str = Field(default="", max_length=60)
    timezone: str = "UTC"
    college: str | None = Field(None, max_length=100)
    programme: str | None = Field(None, max_length=100)
    study_year: StrictInt | None = Field(None, ge=1, le=12)

    @field_validator("timezone")
    @classmethod
    def valid_tz(cls, v):
        try:
            ZoneInfo(v)
        except (ZoneInfoNotFoundError, ValueError):
            raise ValueError("invalid timezone")
        return v


class Preferences(Contract):
    history_storage_enabled: StrictBool = False
    journal_storage_enabled: StrictBool = False
    ai_processing_enabled: StrictBool = False


Rating = Annotated[StrictInt, Field(ge=1, le=5)]


class Entry(Contract):
    id: UUID | None = None
    local_date: date
    timezone: str
    mood: Rating | None = None
    energy: Rating | None = None
    workload: Rating | None = None
    stress_level: Rating | None = None
    sleep_hours: float | None = Field(None, ge=0, le=24, strict=True)
    bedtime_local: str | None = Field(None, pattern="^([01][0-9]|2[0-3]):[0-5][0-9]$")
    confirmed_tags: list[str] = Field(default_factory=list, max_length=10)
    journal_text: str | None = Field(None, max_length=1500)

    @model_validator(mode="after")
    def validate_fields(self):
        Profile.valid_tz(self.timezone)
        if len(set(self.confirmed_tags)) != len(self.confirmed_tags) or set(
            self.confirmed_tags
        ) - set(TAGS):
            raise ValueError("invalid tags")
        if (
            not (self.journal_text or "").strip()
            and not self.confirmed_tags
            and all(
                x is None
                for x in (
                    self.energy,
                    self.mood,
                    self.stress_level,
                    self.workload,
                    self.bedtime_local,
                    self.sleep_hours,
                )
            )
        ):
            raise ValueError("empty")
        return self


class Section(Contract):
    title: str = Field(min_length=1, max_length=100)
    text: str = Field(max_length=6000)


class Brief(Contract):
    id: UUID | None = None
    period_start: date
    period_end: date
    content: list[Section] = Field(min_length=1, max_length=12)

    @model_validator(mode="after")
    def validate_range(self):
        if not 0 <= (self.period_end - self.period_start).days < 14:
            raise ValueError("range")
        return self


class Credentials(Contract):
    email: str = Field(pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$", max_length=254)
    password: str = Field(min_length=1, max_length=128, repr=False)
    owner: StrictBool = False
    owner_setup_code: str | None = Field(default=None, max_length=128, repr=False)


class Password(Contract):
    password: str = Field(min_length=1, max_length=128, repr=False)


class Recovery(Contract):
    email: str = Field(pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$", max_length=254)


class Challenge(Contract):
    factor: UUID
    code: str = Field(pattern="^[0-9]{6}$", repr=False)


class Selected(Contract):
    text: str = Field(min_length=1, max_length=1500)
    consent: StrictBool = False


class Safety(Contract):
    text: str = Field(default="", max_length=1500)
    synthetic: StrictBool = False


class Analysis(Contract):
    end: date
    entries: list[Entry] | None = Field(None, max_length=14)
    metric: Literal["sleep_hours", "mood", "workload", "energy"] = "sleep_hours"


class Resources(Contract):
    phone: str = Field(default="", pattern=r"^(\+[1-9][0-9]{7,14})?$")
    description: str = Field(default="", max_length=120)
    announcement: str = Field(default="", max_length=200)
    professionalApproved: StrictBool = False
    media: Literal["dew", "dusk", "both"] = "both"


class Activation(Contract):
    verified: StrictBool
    resources: Resources


def dates(end):
    return [str(end - timedelta(days=i)) for i in range(13, -1, -1)]


def analysis(entries, end, metric="sleep_hours"):
    records = {r["local_date"]: r for r in entries}
    times = dates(end)
    window = [records.get(t, {}) for t in times]
    points = [r.get(metric) for r in window]
    days = window[-3:]
    low = sum(
        r.get("sleep_hours") is not None
        and r["sleep_hours"] < 5
        and r.get("energy") in (1, 2)
        for r in days
    )
    withdrawal = sum(
        bool({"Disconnected", "Withdrawing"} & set(r.get("confirmed_tags", [])))
        for r in days
    )

    def stats(vals):
        valid = [v for v in vals if v is not None]
        return dict(
            count=len(valid), avg=round(sum(valid) / len(valid), 1) if valid else None
        )

    return dict(
        times=times,
        points=points,
        previous=stats(points[:7]),
        recent=stats(points[7:]),
        low=low,
        withdrawal=withdrawal,
        match=low == 3 and withdrawal >= 2,
        decline=None not in points[-4:]
        and all(x > y for x, y in zip(points[-4:-1], points[-3:])),
        evidence=[
            {k: r.get(k) for k in ["energy", "sleep_hours", "confirmed_tags"]}
            | {"local_date": t}
            for t, r in zip(times, window)
        ],
    )


def demo(end):
    entries = []
    for i, d in enumerate(dates(end)):
        ratings = [4, 4, 3, 4, 5, 4, 4, 4, 3, 3, 3, 2, 2, 3]
        tags = (
            ["Disconnected", "Missed Labs"]
            if i == 11
            else ["Falling Behind", "Poor Sleep"]
            if i == 12
            else ["Falling Behind"]
            if i >= 8
            else ["Friends"]
            if i % 3 == 0
            else ["Small Win"]
        )
        extra = (
            {}
            if i == 13
            else dict(
                energy=ratings[i],
                sleep_hours=[8, 7.5, 7, 8, 8, 7.5, 8, 7, 6, 6.5, 5.5, 4.5, 4][i],
                workload=[2, 3, 2, 2, 2, 3, 2, 3, 4, 4, 4, 5, 5][i],
                confirmed_tags=tags,
                bedtime_local="22:55 23:10 23:30 23:00 22:50 23:05 23:00 23:45 00:20 00:45 01:20 02:10 02:40".split()[
                    i
                ],
            )
        )
        entries.append(
            Entry(local_date=d, timezone="UTC", mood=ratings[i], **extra).model_dump(
                mode="json"
            )
        )
    return dict(
        name="Aarav",
        entries=entries,
        sample=Entry(
            local_date=end,
            timezone="UTC",
            mood=2,
            energy=1,
            workload=5,
            sleep_hours=3,
            bedtime_local="02:55",
            confirmed_tags=list(TAGS[:4]),
            journal_text="Skipped lab again, slept 3 hours, everyone in my hostel seems fine except me and I don't even know how to explain this to a counselor.",
        ),
    )
