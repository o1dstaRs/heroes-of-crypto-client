import type { PlayEvent, PlayJournalEntry, PlaySnapshot } from "./play_protocol";

/** The server's journal tail length (JOURNAL_TAIL_LIMIT in the server's play_session.ts). */
export const JOURNAL_TAIL_LIMIT = 64;

/** Entries kept beyond one tail, so a frame applied late still finds every predecessor it needs. */
const RETAINED_ENTRIES = JOURNAL_TAIL_LIMIT * 4;

/**
 * The journal entries one fight view has received, from every event and every full snapshot.
 *
 * A compact play-events stream (`?journal=compact`, play.proto field 77) sends each live snapshot without its
 * journal tail, which made up most of every frame. The book rebuilds that tail: the last 64 entries up to the
 * snapshot's sequence. That is exactly the tail the server would have sent. Each entry reaches the client in its
 * own event, the server never changes an entry after publishing it, and its per-viewer redaction depends only on
 * the entry, so the copy in the event equals the copy in any later tail. The stream opens with a full snapshot,
 * so the book always starts from a complete tail.
 */
export class JournalTailBook {
    private readonly entries = new Map<number, PlayJournalEntry>();
    private gameId = "";
    public remember(entry: PlayJournalEntry | undefined): void {
        if (!entry || entry.sequence <= 0) return;
        this.entries.set(entry.sequence, entry);
        if (this.entries.size > RETAINED_ENTRIES) this.prune();
    }
    /** Learns a full snapshot's tail; an omitted tail carries nothing to learn. */
    public rememberSnapshot(snapshot: PlaySnapshot | undefined): void {
        if (!snapshot) return;
        this.enterGame(snapshot.gameId);
        if (snapshot.journalTailOmitted) return;
        for (const entry of snapshot.journalTail) this.remember(entry);
    }
    /** The event with an omitted journal tail filled in; any other event is returned unchanged. */
    public complete(event: PlayEvent): PlayEvent {
        this.enterGame(event.gameId);
        this.rememberSnapshot(event.snapshot);
        this.remember(event.journalEntry);
        const snapshot = event.snapshot;
        if (!snapshot?.journalTailOmitted) return event;
        return {
            ...event,
            snapshot: { ...snapshot, journalTail: this.tailAt(snapshot.latestSequence), journalTailOmitted: false },
        };
    }
    /** One book serves one game at a time: another game's frame starts it afresh. */
    private enterGame(gameId: string): void {
        if (!gameId || gameId === this.gameId) return;
        this.gameId = gameId;
        this.entries.clear();
    }
    private tailAt(sequence: number): PlayJournalEntry[] {
        return [...this.entries.values()]
            .filter((entry) => entry.sequence <= sequence)
            .sort((a, b) => a.sequence - b.sequence)
            .slice(-JOURNAL_TAIL_LIMIT);
    }
    private prune(): void {
        const keep = new Set([...this.entries.keys()].sort((a, b) => b - a).slice(0, RETAINED_ENTRIES));
        for (const sequence of this.entries.keys()) if (!keep.has(sequence)) this.entries.delete(sequence);
    }
}
