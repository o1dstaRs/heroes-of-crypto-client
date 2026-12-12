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
 *
 * `coveredThrough` is how far that knowledge is complete: the view has every entry it can see up to that sequence.
 * The stream resumes from it (a heartbeat can move the view's latest sequence past events the stream never
 * delivered), and the view's own actions send it as `journalAfter`, so their responses carry only newer entries.
 */
export class JournalTailBook {
    private readonly entries = new Map<number, PlayJournalEntry>();
    private gameId = "";
    private covered = 0;
    public coveredThrough(): number {
        return this.covered;
    }
    public remember(entry: PlayJournalEntry | undefined): void {
        if (!entry || entry.sequence <= 0) return;
        this.entries.set(entry.sequence, entry);
        if (this.entries.size > RETAINED_ENTRIES) this.prune();
    }
    /** Learns a full snapshot's tail, which covers the journal up to its sequence; an omitted tail teaches nothing. */
    public rememberSnapshot(snapshot: PlaySnapshot | undefined): void {
        if (!snapshot) return;
        this.enterGame(snapshot.gameId);
        if (snapshot.journalTailOmitted || snapshot.journalTailAfter) return;
        for (const entry of snapshot.journalTail) this.remember(entry);
        this.covered = Math.max(this.covered, snapshot.latestSequence);
    }
    /**
     * A stream frame with an omitted journal tail filled in; any other frame is returned unchanged. Frames arrive in
     * sequence order from where the book's coverage ended, so each one extends it.
     */
    public complete(event: PlayEvent): PlayEvent {
        this.enterGame(event.gameId);
        this.rememberSnapshot(event.snapshot);
        this.remember(event.journalEntry);
        this.covered = Math.max(this.covered, event.sequence);
        const snapshot = event.snapshot;
        if (!snapshot?.journalTailOmitted) return event;
        return {
            ...event,
            snapshot: { ...snapshot, journalTail: this.tailAt(snapshot.latestSequence), journalTailOmitted: false },
        };
    }
    /**
     * The view's own action response with its tail made whole. Sent with `journalAfter` = coveredThrough(), the
     * response carries every entry after it, so the merged tail is exact and the coverage reaches the response.
     */
    public completeResponse<T extends { event?: PlayEvent }>(response: T): T {
        const event = response.event;
        const snapshot = event?.snapshot;
        if (!event || !snapshot) return response;
        this.enterGame(snapshot.gameId || event.gameId);
        this.remember(event.journalEntry);
        if (!snapshot.journalTailAfter) {
            this.rememberSnapshot(snapshot);
            return response;
        }
        for (const entry of snapshot.journalTail) this.remember(entry);
        this.covered = Math.max(this.covered, snapshot.latestSequence);
        const journalTail = this.tailAt(snapshot.latestSequence);
        return { ...response, event: { ...event, snapshot: { ...snapshot, journalTail, journalTailAfter: 0 } } };
    }
    /** One book serves one game at a time: another game's frame starts it afresh. */
    private enterGame(gameId: string): void {
        if (!gameId || gameId === this.gameId) return;
        this.gameId = gameId;
        this.entries.clear();
        this.covered = 0;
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
