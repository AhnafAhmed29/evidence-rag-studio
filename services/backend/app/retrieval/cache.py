"""Bounded owner-scoped SQLite snapshots; revision tokens fence retries across processes."""

import threading
from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class IndexedPassage:
    id: str
    version_id: str
    page_id: str
    text: str
    embedding_id: str
    embedding: tuple[float, ...]
    terms: dict[str, int]


class CorpusCache:
    def __init__(self, max_passages: int = 20_000, max_units: int = 2_000_000):
        self.max_passages = max_passages
        self.max_units = max_units
        self.entries: OrderedDict[tuple[str, str, str], tuple[IndexedPassage, ...]] = OrderedDict()
        self.weights: dict[tuple[str, str, str], int] = {}
        self.lock = threading.Lock()
        self.count = self.units = 0

    def _remove(self, key: tuple[str, str, str]) -> None:
        self.count -= len(self.entries.pop(key))
        self.units -= self.weights.pop(key)

    def get(
        self, key: tuple[str, str, str], load: Callable[[], tuple[IndexedPassage, ...]]
    ) -> tuple[IndexedPassage, ...]:
        with self.lock:
            if key in self.entries:
                self.entries.move_to_end(key)
                return self.entries[key]
        value = load()
        # Bound stored vector elements, text characters, and term maps, even for wider models.
        weight = sum(
            len(p.embedding) + len(p.text) + sum(len(t) + 8 for t in p.terms) for p in value
        )
        with self.lock:
            if key in self.entries:
                return self.entries[key]
            if len(value) <= self.max_passages and weight <= self.max_units:
                for old in list(self.entries):
                    if old[:2] == key[:2]:
                        self._remove(old)
                while self.entries and (
                    self.count + len(value) > self.max_passages
                    or self.units + weight > self.max_units
                    or len(self.entries) >= 64
                ):
                    self._remove(next(iter(self.entries)))
                self.entries[key] = value
                self.weights[key] = weight
                self.count += len(value)
                self.units += weight
        return value

    def invalidate(self, owner: str, versions: list[str]) -> None:
        with self.lock:
            for key in list(self.entries):
                if key[0] == owner and key[1] in versions:
                    self._remove(key)
