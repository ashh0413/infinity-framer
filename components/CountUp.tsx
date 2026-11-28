import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"
import { animate, useInView } from "framer-motion"
import { useEffect, useRef, type CSSProperties } from "react"

interface CountUpProps {
    value: number
    prefix: string
    suffix: string
    duration: number
    size: number
    color: string
    suffixColor: string
    suffixScale: number
    replay: boolean
    trigger: "inView" | "play"
    play: boolean
    unit: string
    weight: number
    style?: CSSProperties
}

// 0–9 plus a trailing 0 so a column can roll from 9 back to 0 without jumping
const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

/**
 * Count Up — rolls the number up from 0 like an odometer when it scrolls into view.
 * Every digit slides continuously on the GPU (no React re-renders per frame), so even small numbers move smoothly.
 *
 * @framerIntrinsicWidth 120
 * @framerIntrinsicHeight 64
 *
 * @framerSupportedLayoutWidth auto
 * @framerSupportedLayoutHeight auto
 */
export default function CountUp(props: CountUpProps) {
    const {
        value = 12,
        prefix = "",
        suffix = "+",
        duration = 2.4,
        size = 64,
        color = "#151515",
        suffixColor = "#151515",
        suffixScale = 0.62,
        replay = true,
        trigger = "inView",
        play = false,
        unit = "",
        weight = 500,
    } = props

    const target = Math.max(0, Math.round(value))
    const places = String(target).length
    const isStatic = useIsStaticRenderer()
    const rootRef = useRef<HTMLSpanElement>(null)
    const stripRefs = useRef<(HTMLSpanElement | null)[]>([])
    const colRefs = useRef<(HTMLSpanElement | null)[]>([])
    // replay: roll again every time it scrolls back into view (and reset when it leaves)
    const inView = useInView(rootRef, { once: !replay, amount: 0.6 })

    // position every digit strip for a (fractional) value v
    const paint = (v: number) => {
        for (let i = 0; i < places; i++) {
            const p = Math.pow(10, i) // place value of this column: ones, tens, hundreds…
            const whole = Math.floor(v / p)
            // the ones column rolls continuously; higher columns roll only while the column below carries over
            const carry = i === 0 ? v - Math.floor(v) : clamp01((v % p) - (p - 1))
            const pos = (whole % 10) + carry
            const c = places - 1 - i
            const strip = stripRefs.current[c]
            if (strip) strip.style.transform = `translate3d(0, ${(-pos * 100) / 11}%, 0)`
            // leading columns fade in as the number grows into them
            const col = colRefs.current[c]
            if (col) col.style.opacity = i === 0 ? "1" : String(clamp01(v - (p - 1)))
        }
    }

    useEffect(() => {
        if (isStatic) {
            paint(target)
            return
        }
        // "play" mode: show the full number at rest and count up from 0 each time play turns on (e.g. a hover variant)
        if (trigger === "play" && !play) {
            paint(target)
            return
        }
        if (trigger === "inView" && !inView) {
            paint(0)
            return
        }
        const controls = animate(0, target, {
            duration,
            ease: [0.22, 1, 0.36, 1],
            onUpdate: paint,
        })
        return () => controls.stop()
    }, [inView, play, trigger, target, duration, isStatic])

    const digit: CSSProperties = { display: "block", height: "1em", lineHeight: 1 }

    return (
        <span
            ref={rootRef}
            role="img"
            aria-label={`${prefix}${target}${unit}${suffix}`}
            style={{
                ...props.style,
                position: "relative",
                display: "inline-flex",
                alignItems: "flex-start",
                whiteSpace: "nowrap",
                minWidth: "max-content",
                color,
                fontFamily: '"Roboto", "Roboto Placeholder", sans-serif',
                fontWeight: weight,
                fontSize: size,
                letterSpacing: `${-size * 0.047}px`,
                lineHeight: 1,
                fontVariantNumeric: "tabular-nums",
            }}
        >
            {prefix && <span>{prefix}</span>}
            {Array.from({ length: places }, (_, c) => (
                <span
                    key={c}
                    ref={(el) => {
                        colRefs.current[c] = el
                    }}
                    aria-hidden
                    style={{ display: "inline-block", position: "relative", height: "1em", overflow: "hidden" }}
                >
                    {/* invisible digit gives the column its width; the strip rolls over it */}
                    <span style={{ ...digit, visibility: "hidden" }}>0</span>
                    <span
                        ref={(el) => {
                            stripRefs.current[c] = el
                        }}
                        style={{
                            position: "absolute",
                            left: 0,
                            top: 0,
                            width: "100%",
                            height: "1100%",
                            willChange: "transform",
                            transform: isStatic ? undefined : "translate3d(0, 0, 0)",
                        }}
                    >
                        {DIGITS.map((d, k) => (
                            <span key={k} style={{ ...digit, height: `${100 / 11}%` }}>
                                {d}
                            </span>
                        ))}
                    </span>
                </span>
            ))}
            {unit && <span>{unit}</span>}
            {suffix && (
                <span
                    aria-hidden
                    style={{ color: suffixColor, fontSize: size * suffixScale, lineHeight: 1, marginLeft: "0.06em", letterSpacing: 0 }}
                >
                    {suffix}
                </span>
            )}
        </span>
    )
}

addPropertyControls(CountUp, {
    value: { type: ControlType.Number, title: "Value", defaultValue: 12, min: 0, max: 1000000, step: 1, displayStepper: true },
    prefix: { type: ControlType.String, title: "Prefix", defaultValue: "" },
    suffix: { type: ControlType.String, title: "Suffix", defaultValue: "+" },
    duration: { type: ControlType.Number, title: "Duration", defaultValue: 2.4, min: 0.2, max: 6, step: 0.1, unit: "s" },
    size: { type: ControlType.Number, title: "Size", defaultValue: 64, min: 12, max: 200, step: 1, unit: "px" },
    color: { type: ControlType.Color, title: "Color", defaultValue: "#151515" },
    suffixColor: { type: ControlType.Color, title: "Suffix Color", defaultValue: "#151515" },
    suffixScale: { type: ControlType.Number, title: "Suffix Size", defaultValue: 0.62, min: 0.3, max: 1, step: 0.01 },
    weight: { type: ControlType.Number, title: "Weight", defaultValue: 500, min: 100, max: 900, step: 100 },
    unit: { type: ControlType.String, title: "Unit", defaultValue: "", description: "Full-size letters after the number, e.g. M or K." },
    trigger: { type: ControlType.Enum, title: "Trigger", options: ["inView", "play"], optionTitles: ["In View", "Play"], defaultValue: "inView", displaySegmentedControl: true },
    play: { type: ControlType.Boolean, title: "Play", defaultValue: false, description: "Counts up from 0 each time this turns on. Turn it on in a hover variant.", hidden: (p) => p.trigger !== "play" },
    replay: { type: ControlType.Boolean, title: "Replay", defaultValue: true, description: "Roll again each time it scrolls into view.", hidden: (p) => p.trigger === "play" },
})
