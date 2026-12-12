import { describe, expect, test } from "bun:test";

import { JOURNAL_TAIL_LIMIT, JournalTailBook } from "./journalTailBook";
import { PlayEventKind, type PlayEvent, type PlayJournalEntry, type PlaySnapshot } from "./play_protocol";

const entry = (sequence: number): PlayJournalEntry =>
    ({
        sequence,
        actionId: `a${sequence}`,
        playerId: "p",
        team: 1,
        actionType: 3,
        actionJson: "{}",
        eventsJson: "[]",
        acceptedAtMs: sequence,
    }) as PlayJournalEntry;

const tail = (to: number) =>
    Array.from({ length: Math.min(to, JOURNAL_TAIL_LIMIT) }, (_, i) =>
        entry(to - Math.min(to, JOURNAL_TAIL_LIMIT) + i + 1),
    );

const event = (sequence: number, omitted: boolean, withEntry = true): PlayEvent =>
    ({
        sequence,
        kind: PlayEventKind.ACTION_ACCEPTED,
        gameId: "g1",
        journalEntry: withEntry ? entry(sequence) : undefined,
        snapshot: {
            latestSequence: sequence,
            journalTail: omitted ? [] : tail(sequence),
            journalTailOmitted: omitted,
        } as unknown as PlaySnapshot,
    }) as PlayEvent;

describe("JournalTailBook", () => {
    test("rebuilds each omitted tail exactly, across the 64-entry window", () => {
        const book = new JournalTailBook();
        expect(book.complete(event(10, false)).snapshot?.journalTail).toEqual(tail(10));
        for (let sequence = 11; sequence <= 200; sequence += 1) {
            const completed = book.complete(event(sequence, true));
            expect(completed.snapshot?.journalTailOmitted).toBe(false);
            expect(completed.snapshot?.journalTail).toEqual(tail(sequence));
        }
    });

    test("an event without an entry keeps the tail at its own sequence; full snapshots pass through unchanged", () => {
        const book = new JournalTailBook();
        book.complete(event(70, false));
        const connected = book.complete(event(71, true, false));
        expect(connected.snapshot?.journalTail).toEqual(tail(70));
        const full = event(72, false);
        expect(book.complete(full)).toBe(full);
    });

    test("another game's frame starts the book afresh", () => {
        const book = new JournalTailBook();
        book.complete(event(30, false));
        const other = { ...event(3, false), gameId: "g2" } as PlayEvent;
        book.complete({ ...other, snapshot: { ...other.snapshot!, gameId: "g2" } });
        const next = { ...event(4, true), gameId: "g2" } as PlayEvent;
        expect(book.complete({ ...next, snapshot: { ...next.snapshot!, gameId: "g2" } }).snapshot?.journalTail).toEqual(
            tail(4),
        );
    });

    test("a late full snapshot from an action response or poll only adds entries", () => {
        const book = new JournalTailBook();
        book.complete(event(5, false));
        book.rememberSnapshot(event(4, false).snapshot);
        expect(book.complete(event(6, true)).snapshot?.journalTail).toEqual(tail(6));
    });
});
