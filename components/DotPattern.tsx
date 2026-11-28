import { addPropertyControls, ControlType } from "framer"
import type { CSSProperties } from "react"

interface DotPatternProps {
    dotColor: string
    dotOpacity: number
    dotSize: number
    spacing: number
    fade: number
    glow: boolean
    glowColor: string
    glowOpacity: number
    glowSize: number
    glowX: number
    glowY: number
    style?: CSSProperties
}

/**
 * Dot Pattern — a soft dot grid that fades toward the edges, with an optional warm glow.
 * Place it as an absolute, full-size layer behind a section's content.
 *
 * @framerIntrinsicWidth 1200
 * @framerIntrinsicHeight 600
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 */
export default function DotPattern(props: DotPatternProps) {
    const {
        dotColor = "#151515",
        dotOpacity = 0.14,
        dotSize = 1.4,
        spacing = 24,
        fade = 70,
        glow = false,
        glowColor = "#0A58D0",
        glowOpacity = 0.14,
        glowSize = 45,
        glowX = 50,
        glowY = 50,
    } = props

    // edge fade: dots are solid in the middle and disappear toward the edges
    const mask = `radial-gradient(ellipse ${fade}% ${fade}% at 50% 50%, #000 35%, transparent 100%)`

    return (
        <div
            aria-hidden
            style={{
                ...props.style,
                position: "relative",
                width: "100%",
                height: "100%",
                overflow: "hidden",
                pointerEvents: "none",
            }}
        >
            <div
                style={{
                    position: "absolute",
                    inset: 0,
                    opacity: dotOpacity,
                    backgroundImage: `radial-gradient(circle, ${dotColor} ${dotSize}px, transparent ${dotSize + 0.6}px)`,
                    backgroundSize: `${spacing}px ${spacing}px`,
                    backgroundPosition: "center center",
                    WebkitMaskImage: mask,
                    maskImage: mask,
                }}
            />
            {glow && (
                <div
                    style={{
                        position: "absolute",
                        inset: 0,
                        opacity: glowOpacity,
                        background: `radial-gradient(ellipse ${glowSize}% ${glowSize}% at ${glowX}% ${glowY}%, ${glowColor} 0%, transparent 70%)`,
                    }}
                />
            )}
        </div>
    )
}

addPropertyControls(DotPattern, {
    dotColor: { type: ControlType.Color, title: "Dot Color", defaultValue: "#151515" },
    dotOpacity: { type: ControlType.Number, title: "Dot Opacity", defaultValue: 0.14, min: 0, max: 1, step: 0.01 },
    dotSize: { type: ControlType.Number, title: "Dot Size", defaultValue: 1.4, min: 0.5, max: 6, step: 0.1, unit: "px" },
    spacing: { type: ControlType.Number, title: "Spacing", defaultValue: 24, min: 8, max: 80, step: 1, unit: "px" },
    fade: { type: ControlType.Number, title: "Edge Fade", defaultValue: 70, min: 30, max: 200, step: 1, unit: "%", description: "Lower = dots fade out sooner toward the edges." },
    glow: { type: ControlType.Boolean, title: "Glow", defaultValue: false },
    glowColor: { type: ControlType.Color, title: "Glow Color", defaultValue: "#0A58D0", hidden: (p) => !p.glow },
    glowOpacity: { type: ControlType.Number, title: "Glow Opacity", defaultValue: 0.14, min: 0, max: 1, step: 0.01, hidden: (p) => !p.glow },
    glowSize: { type: ControlType.Number, title: "Glow Size", defaultValue: 45, min: 10, max: 120, step: 1, unit: "%", hidden: (p) => !p.glow },
    glowX: { type: ControlType.Number, title: "Glow X", defaultValue: 50, min: 0, max: 100, step: 1, unit: "%", hidden: (p) => !p.glow },
    glowY: { type: ControlType.Number, title: "Glow Y", defaultValue: 50, min: 0, max: 100, step: 1, unit: "%", hidden: (p) => !p.glow },
})
