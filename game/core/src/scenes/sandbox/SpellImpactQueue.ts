export interface PendingSpellImpact {
    finished: Promise<boolean>;
    present: () => void;
    cancel: () => void;
}

/** Contact callbacks keep the action open until all deliveries, including returns, have landed. */
export class SpellImpactQueue {
    private readonly pending = new Set<PendingSpellImpact>();
    private generation = 0;
    public get active(): boolean {
        return this.pending.size > 0;
    }
    public async wait(): Promise<boolean> {
        const generation = this.generation;
        while (this.pending.size > 0 && generation === this.generation) {
            const results = await Promise.all([...this.pending].map((impact) => impact.finished));
            if (!results.every(Boolean)) return false;
        }
        return generation === this.generation;
    }
    public add(callback: () => void): PendingSpellImpact {
        let resolve!: (completed: boolean) => void;
        const finished = new Promise<boolean>((done) => {
            resolve = done;
        });
        const settle = (completed: boolean) => {
            if (this.pending.delete(impact)) resolve(completed);
        };
        const impact: PendingSpellImpact = {
            finished,
            present: () => {
                if (!this.pending.has(impact)) return;
                try {
                    callback();
                    settle(true);
                } catch (error) {
                    settle(false);
                    throw error;
                }
            },
            cancel: () => settle(false),
        };
        this.pending.add(impact);
        return impact;
    }
    public cancel(): void {
        this.generation++;
        for (const impact of this.pending) impact.cancel();
    }
}
