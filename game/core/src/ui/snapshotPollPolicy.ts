/** The event stream counts as live while it has delivered something (a frame or the 1s heartbeat) this recently. */
export const LIVE_STREAM_SILENCE_MS = 5_000;
/** A stream silent this long (15 heartbeats) has stalled without closing: the fight view reconnects it. */
export const STREAM_STALL_MS = 15_000;
/** How often the fallback snapshot poll still runs while the event stream is live. */
export const LIVE_STREAM_RESYNC_MS = 30_000;

export interface SnapshotPollState {
    now: number;
    /** When the event stream last delivered anything; 0 = not connected. */
    streamDataAt: number;
    /** When the last poll ran; 0 = never. */
    lastPollAt: number;
    /** A finished match: a co-op sandbox keeps polling for its rematch flow, which the stream does not carry. */
    matchFinished: boolean;
}

/**
 * Whether the fight view's fallback snapshot poll (every 4s) should fetch now. While the stream is live every fight
 * change already arrives with a snapshot, so the poll only resyncs every 30s: a full snapshot every 4s cost more
 * traffic than the stream itself. The first poll always runs.
 */
export const shouldPollSnapshot = ({ now, streamDataAt, lastPollAt, matchFinished }: SnapshotPollState): boolean => {
    if (lastPollAt <= 0 || matchFinished) return true;
    const streamLive = streamDataAt > 0 && now - streamDataAt < LIVE_STREAM_SILENCE_MS;
    return !streamLive || now - lastPollAt >= LIVE_STREAM_RESYNC_MS;
};
