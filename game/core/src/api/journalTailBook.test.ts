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

    test("an action response trimmed after the book's coverage merges to the exact tail and extends the coverage", () => {
        const book = new JournalTailBook();
        book.complete(event(100, false));
        for (let sequence = 101; sequence <= 130; sequence += 1) book.complete(event(sequence, true));
        expect(book.coveredThrough()).toBe(130);
        // The opponent acted (131-139) before the stream delivered it; the response carries everything after 130.
        const trimmed = {
            accepted: true,
            event: {
                ...event(140, false),
                snapshot: { ...event(140, false).snapshot!, journalTail: tail(140).slice(-10), journalTailAfter: 130 },
            },
        };
        const completed = book.completeResponse(trimmed);
        expect(completed.event?.snapshot?.journalTail).toEqual(tail(140));
        expect(completed.event?.snapshot?.journalTailAfter).toBe(0);
        expect(book.coveredThrough()).toBe(140);
        // The stream then catches up; its frames still rebuild exactly.
        for (let sequence = 131; sequence <= 145; sequence += 1)
            expect(book.complete(event(sequence, true)).snapshot?.journalTail).toEqual(tail(sequence));
    });

    test("a full action response is learned and returned unchanged; a response without an event passes through", () => {
        const book = new JournalTailBook();
        book.complete(event(10, false));
        const full = { accepted: true, event: event(20, false) };
        expect(book.completeResponse(full)).toBe(full);
        expect(book.coveredThrough()).toBe(20);
        const pong: { accepted: boolean; event?: PlayEvent } = { accepted: true };
        expect(book.completeResponse(pong)).toBe(pong);
    });

    test("coverage only grows from what the book received, so a resume never skips entries", () => {
        const book = new JournalTailBook();
        expect(book.coveredThrough()).toBe(0);
        book.complete(event(50, false));
        book.complete(event(51, true));
        expect(book.coveredThrough()).toBe(51);
        book.rememberSnapshot(event(40, false).snapshot);
        expect(book.coveredThrough()).toBe(51);
        // A trimmed snapshot teaches nothing on its own: only completeResponse can merge it.
        book.rememberSnapshot({ ...event(60, false).snapshot!, journalTail: [], journalTailAfter: 51 });
        expect(book.coveredThrough()).toBe(51);
    });

    test("a late full snapshot from an action response or poll only adds entries", () => {
        const book = new JournalTailBook();
        book.complete(event(5, false));
        book.rememberSnapshot(event(4, false).snapshot);
        expect(book.complete(event(6, true)).snapshot?.journalTail).toEqual(tail(6));
    });
});
