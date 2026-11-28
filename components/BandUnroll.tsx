import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"
import { useEffect, useId, useRef, useState, type CSSProperties } from "react"

interface Stat {
    value: number
    suffix: string
    label: string
    image?: { src: string; srcSet?: string; alt?: string }
}

interface BandUnrollProps {
    stats: Stat[]
    cardColor: string
    textColor: string
    suffixColor: string
    backColor: string
    numberSize: number
    labelSize: number
    cardHeight: number
    gap: number
    radius: number
    twist: number
    duration: number
    dots: boolean
    dotColor: string
    style?: CSSProperties
}

const IMG = "https://framerusercontent.com/images/GfGkADagM4KEibNcIiRUWlfrR0.jpg"
const DEFAULT_STATS: Stat[] = [
    { value: 12, suffix: "+", label: "Years active" },
    { value: 350, suffix: "+", label: "Brands built" },
    { value: 98, suffix: "%", label: "Client retention" },
    { value: 40, suffix: "+", label: "Awards won" },
]

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/**
 * Scroll progress (0…1) of the element: 0 when its top is at 98% of the viewport height, 1 at 30%.
 * Plain React + DOM (no animation library), listening to scroll on any container so it works on the
 * live site and in Framer Preview. Starts at 1 so the stats are always visible if anything fails.
 */
function useProgress(ref: { current: HTMLElement | null }, enabled: boolean) {
    const [p, setP] = useState(1)
    useEffect(() => {
        if (!enabled || typeof window === "undefined") return
        let raf = 0
        let target = 0
        let cur = -1
        const read = () => {
            const el = ref.current
            if (!el) return
            const vh = window.innerHeight || 1
            const top = el.getBoundingClientRect().top
            target = clamp((vh * 0.98 - top) / (vh * 0.68))
        }
        // ease the shown progress toward the scroll position every frame, so wheel steps glide
        const tick = () => {
            raf = 0
            read()
            if (cur < 0) cur = target
            cur += (target - cur) * 0.09
            if (Math.abs(target - cur) < 0.0005) cur = target
            setP(cur)
            if (cur !== target) raf = requestAnimationFrame(tick)
        }
        const kick = () => {
            if (!raf) raf = requestAnimationFrame(tick)
        }
        kick()
        const t = window.setTimeout(kick, 400)
        document.addEventListener("scroll", kick, { capture: true, passive: true })
        window.addEventListener("resize", kick)
        return () => {
            document.removeEventListener("scroll", kick, true)
            window.removeEventListener("resize", kick)
            window.clearTimeout(t)
            if (raf) cancelAnimationFrame(raf)
        }
    }, [enabled])
    return p
}

/** Counts up from 0 to `to` each time `run` turns on */
function useCount(to: number, run: boolean, duration: number) {
    const [n, setN] = useState(to)
    useEffect(() => {
        if (!run) {
            setN(0)
            return
        }
        if (typeof window === "undefined") return
        let raf = 0
        const t0 = performance.now()
        const tick = (now: number) => {
            const t = clamp((now - t0) / (duration * 1000))
            setN(Math.round(to * easeOut(t)))
            if (t < 1) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(raf)
    }, [run, to, duration])
    return n
}


const RW = 300
const RH = 170

/** Halftone dots behind each stat, fading in from the left so the number stays clear. */
function DotsBg(props: { color: string }) {
    const id = useId().replace(/:/g, "")
    return (
        <svg aria-hidden viewBox={`0 0 ${RW} ${RH}`} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
            <defs>
                <pattern id={`d${id}`} width="10" height="10" patternUnits="userSpaceOnUse">
                    <circle cx="5" cy="5" r="1.6" fill={props.color} />
                </pattern>
                <linearGradient id={`g${id}`} x1="0" x2="1">
                    <stop offset="0" stopColor="#fff" stopOpacity="0" />
                    <stop offset="1" stopColor="#fff" stopOpacity="1" />
                </linearGradient>
                <mask id={`m${id}`}>
                    <rect width={RW} height={RH} fill={`url(#g${id})`} />
                </mask>
            </defs>
            <rect width={RW} height={RH} fill={`url(#d${id})`} mask={`url(#m${id})`} />
        </svg>
    )
}

function Card(props: { stat: Stat; index: number; count: number; progress: number; p: BandUnrollProps; animate: boolean }) {
    const { stat, index, count, progress, p, animate } = props
    const c = count > 1 ? index / (count - 1) - 0.5 : 0
    const phase = c * Math.PI * 1.7

    // stage 1 (0 → 0.5): twisted band pose → flat row, photo side up
    const a = easeInOut(clamp(progress / 0.55))
    // stage 2: each card flips to its stat a little after the previous one
    const flipStart = 0.42 + index * 0.08
    const flipEnd = Math.min(1, flipStart + 0.32)
    const f = easeInOut(clamp((progress - flipStart) / (flipEnd - flipStart)))

    const ry = lerp(180 + Math.sin(phase) * p.twist, 180, a) * (1 - f) // 180 → 0 while flipping
    const rx = lerp(Math.cos(phase) * 18, 0, a)
    const rz = lerp(-Math.sin(phase) * 9, 0, a)
    const y = lerp(Math.sin(phase * 1.25) * 70 - 40, 0, a)
    const s = lerp(0.84, 1, a)
    const front = Math.cos((ry * Math.PI) / 180) >= 0

    const run = !animate || progress >= flipStart + (flipEnd - flipStart) * 0.5
    const n = useCount(stat.value, run, animate ? p.duration : 0.0001)

    const face: CSSProperties = { position: "absolute", inset: 0, borderRadius: p.radius, overflow: "hidden" }

    return (
        <div style={{ position: "relative", height: p.cardHeight, perspective: 1400 }}>
            <div
                style={{
                    position: "absolute",
                    inset: 0,
                    transform: animate
                        ? `translateY(${y}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s})`
                        : "none",
                    willChange: animate ? "transform" : undefined,
                }}
            >
                {front ? (
                    <div
                        style={{
                            ...face,
                            background: p.cardColor,
                            display: "flex",
                            alignItems: "center",
                            gap: 15,
                            padding: "0 24px",
                            boxSizing: "border-box",
                            fontFamily: '"Roboto", "Roboto Placeholder", sans-serif',
                            color: p.textColor,
                        }}
                    >
                        {p.dots && <DotsBg color={p.dotColor} />}
                        <div style={{ position: "relative", display: "flex", alignItems: "flex-start", fontSize: p.numberSize, fontWeight: 500, lineHeight: 1, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
                            {n}
                            <span style={{ fontSize: p.numberSize * 0.5, lineHeight: 1, marginTop: -2, color: p.suffixColor }}>{stat.suffix}</span>
                        </div>
                        <div style={{ position: "relative", fontSize: p.labelSize, fontWeight: 500, lineHeight: 1.3 }}>{stat.label}</div>
                    </div>
                ) : (
                    <div style={{ ...face, transform: "scaleX(-1)", background: p.backColor }}>
                        <img
                            src={stat.image?.src || IMG}
                            srcSet={stat.image?.srcSet}
                            alt={stat.image?.alt || ""}
                            draggable={false}
                            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                        />
                    </div>
                )}
            </div>
        </div>
    )
}

/**
 * Band Unroll — the stats strip that continues the Twist Band hero. As it scrolls in, the cards
 * start twisted like the hero band (photo side up), straighten into a flat row, then flip one by
 * one to reveal the stat and count up. Scrolling back reverses it.
 *
 * @framerIntrinsicWidth 1200
 * @framerIntrinsicHeight 170
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function BandUnroll(props: BandUnrollProps) {
    const stats = props.stats && props.stats.length ? props.stats : DEFAULT_STATS
    const p: BandUnrollProps = {
        ...props,
        stats,
        cardColor: props.cardColor || "#0A58D0",
        textColor: props.textColor || "#151515",
        suffixColor: props.suffixColor || props.textColor || "#151515",
        backColor: props.backColor || "#F7F7F7",
        numberSize: props.numberSize ?? 64,
        labelSize: props.labelSize ?? 20,
        cardHeight: typeof props.cardHeight === "number" ? props.cardHeight : 170,
        gap: props.gap ?? 20,
        radius: props.radius ?? 20,
        twist: props.twist ?? 55,
        duration: props.duration ?? 2,
        dots: props.dots ?? true,
        dotColor: props.dotColor || "rgba(21, 21, 21, 0.13)",
    }
    const isStatic = useIsStaticRenderer()
    const ref = useRef<HTMLDivElement>(null)
    const [mounted, setMounted] = useState(false)
    useEffect(() => setMounted(true), [])
    const animate = mounted && !isStatic
    const progress = useProgress(ref, animate)

    // columns follow the component's own width: 4 → 2 → 1
    const [cols, setCols] = useState(stats.length)
    useEffect(() => {
        const el = ref.current
        if (!el) return
        const update = () => {
            const w = el.getBoundingClientRect().width
            const next = w < 520 ? 1 : w < 900 ? 2 : stats.length
            setCols((c) => (c === next ? c : next))
        }
        update()
        if (typeof ResizeObserver === "undefined") return
        const ro = new ResizeObserver(update)
        ro.observe(el)
        return () => ro.disconnect()
    }, [stats.length])

    return (
        <div
            ref={ref}
            style={{
                ...props.style,
                position: "relative",
                width: "100%",
                display: "grid",
                gridTemplateColumns: `repeat(${Math.max(1, cols)}, minmax(0, 1fr))`,
                gap: p.gap,
            }}
        >
            {stats.map((s, i) => (
                <Card key={i} stat={s} index={i} count={stats.length} progress={animate ? progress : 1} p={p} animate={animate} />
            ))}
        </div>
    )
}

addPropertyControls(BandUnroll, {
    stats: {
        type: ControlType.Array,
        title: "Stats",
        control: {
            type: ControlType.Object,
            controls: {
                value: { type: ControlType.Number, title: "Value", defaultValue: 12, min: 0, max: 100000, step: 1 },
                suffix: { type: ControlType.String, title: "Suffix", defaultValue: "+" },
                label: { type: ControlType.String, title: "Label", defaultValue: "Years active" },
                image: { type: ControlType.ResponsiveImage, title: "Back Image" },
            },
        },
        defaultValue: DEFAULT_STATS,
        maxCount: 6,
    },
    cardColor: { type: ControlType.Color, title: "Card", defaultValue: "#0A58D0" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#151515" },
    suffixColor: { type: ControlType.Color, title: "Suffix", defaultValue: "#151515" },
    backColor: { type: ControlType.Color, title: "Back Placeholder", defaultValue: "#F7F7F7" },
    dots: { type: ControlType.Boolean, title: "Dot Pattern", defaultValue: true, description: "Halftone dots behind each stat." },
    dotColor: { type: ControlType.Color, title: "Dots", defaultValue: "rgba(21, 21, 21, 0.13)", hidden: (p: any) => p.dots === false },
    numberSize: { type: ControlType.Number, title: "Number Size", defaultValue: 64, min: 24, max: 120, step: 1, unit: "px" },
    labelSize: { type: ControlType.Number, title: "Label Size", defaultValue: 20, min: 12, max: 32, step: 1, unit: "px" },
    cardHeight: { type: ControlType.Number, title: "Card Height", defaultValue: 170, min: 100, max: 320, step: 1, unit: "px" },
    gap: { type: ControlType.Number, title: "Gap", defaultValue: 20, min: 0, max: 60, step: 1, unit: "px" },
    radius: { type: ControlType.Number, title: "Radius", defaultValue: 20, min: 0, max: 40, step: 1, unit: "px" },
    twist: { type: ControlType.Number, title: "Twist", defaultValue: 55, min: 0, max: 90, step: 1, unit: "°", description: "How twisted the cards start, like the hero band." },
    duration: { type: ControlType.Number, title: "Count Time", defaultValue: 2, min: 0.4, max: 5, step: 0.1, unit: "s" },
})
