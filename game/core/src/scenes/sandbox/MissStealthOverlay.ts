import { Container, Graphics, Sprite } from "pixi.js";

import { MISS_STEALTH, type MissStealthFrame } from "./missStealth";

/** Two copies of the live creature cel. The scanner only draws through the moving data bands. */
export class MissStealthOverlay {
    private readonly root = new Container({ label: "miss-stealth", eventMode: "none" });
    private readonly echo = new Sprite({ tint: MISS_STEALTH.echo.color, blendMode: "add" });
    private readonly scan = new Sprite({ tint: MISS_STEALTH.scan.color, blendMode: "add" });
    private readonly bands = new Graphics();
    private frame?: MissStealthFrame;
    public constructor() {
        this.root.addChild(this.echo, this.scan, this.bands);
        this.scan.mask = this.bands;
    }
    public show(body: Sprite, frame: MissStealthFrame, opacity: number): void {
        this.frame = frame;
        this.root.alpha = opacity;
        if (this.root.parent !== body.parent) body.parent?.addChild(this.root);
        this.follow(body);
    }
    public follow(body: Sprite): void {
        const frame = this.frame;
        if (!frame) return;
        const { orig, trim } = body.texture;
        const width = trim?.width ?? orig.width;
        const height = trim?.height ?? orig.height;
        const x = (trim?.x ?? 0) - orig.width * body.anchor.x;
        const y = (trim?.y ?? 0) - orig.height * body.anchor.y;
        this.root.position.copyFrom(body.position);
        this.root.scale.copyFrom(body.scale);
        this.root.rotation = body.rotation;
        this.setDepth(body.zIndex);

        this.echo.texture = body.texture;
        this.echo.anchor.copyFrom(body.anchor);
        this.echo.x = width * MISS_STEALTH.echo.shift * frame.echoTravel;
        this.echo.alpha = MISS_STEALTH.echo.opacity * frame.strength;
        this.scan.texture = body.texture;
        this.scan.anchor.copyFrom(body.anchor);
        this.scan.x = width * MISS_STEALTH.scan.shift * frame.strength;
        this.scan.alpha = MISS_STEALTH.scan.opacity * frame.strength;
        this.bands.clear();
        for (const band of MISS_STEALTH.bands) {
            this.bands.rect(
                this.scan.x + x + width * band.x,
                y + height * (frame.scanLine + band.y),
                width * band.width,
                height * band.height,
            );
        }
        this.bands.fill(0xffffff);
    }
    public setDepth(depth: number): void {
        this.root.zIndex = depth + 0.001;
    }
    public hide(): void {
        this.frame = undefined;
        this.root.removeFromParent();
    }
    public destroy(): void {
        this.root.destroy({ children: true });
    }
}
