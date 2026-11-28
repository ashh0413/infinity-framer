import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"
import { useEffect, useRef, type CSSProperties } from "react"

interface RibbonMarqueeProps {
    images: { src: string; srcSet?: string; alt?: string }[]
    ribbonColor: string
    cardColor: string
    ribbonWidth: number
    amplitude: number
    wavelength: number
    cardWidth: number
    cardHeight: number
    gap: number
    speed: number
    twistSpeed: number
    radius: number
    style?: CSSProperties
}

const IMG = "https://framerusercontent.com/images/GfGkADagM4KEibNcIiRUWlfrR0.jpg"

/**
 * Ribbon Marquee — a twisting orange ribbon that waves across the full width, with image cards
 * riding along it in an endless loop. The ribbon's twist travels along its length and the cards
 * squash and tilt with it. Plain React + DOM/SVG; pauses when off screen.
 *
 * @framerIntrinsicWidth 1440
 * @framerIntrinsicHeight 360
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 */
export default function RibbonMarquee(props: RibbonMarqueeProps) {
    const images = props.images && props.images.length ? props.images : [{ src: IMG }]
    const ribbonColor = props.ribbonColor || "#0A58D0"
    const cardColor = props.cardColor || "#151515"
    const ribbonWidth = props.ribbonWidth ?? 70
    const amplitude = props.amplitude ?? 70
    const wavelength = props.wavelength ?? 900
    const cardW = props.cardWidth ?? 74
    const cardH = props.cardHeight ?? 96
    const gap = props.gap ?? 70
    const speed = props.speed ?? 60
    const twistSpeed = props.twistSpeed ?? 0.6
    const radius = props.radius ?? 6

    const isStatic = useIsStaticRenderer()
    const rootRef = useRef<HTMLDivElement>(null)
    const pathRef = useRef<SVGPathElement>(null)
    const cardRefs = useRef<(HTMLDivElement | null)[]>([])
    const spacing = cardW + gap

    useEffect(() => {
        const root = rootRef.current
        if (!root || typeof window === "undefined") return
        let raf = 0
        let visible = true
        let last = performance.now()
        let offset = 0
        let t = 0

        const draw = () => {
            // the canvas can render before layout; fall back to a full-width estimate there
            const w = Math.max(root.clientWidth, isStatic ? 1440 : 0) || 1
            const h = root.clientHeight || 1
            const cy = h / 2
            const k = (Math.PI * 2) / wavelength
            const yAt = (x: number) => cy + amplitude * Math.sin(k * x + t * 0.35)
            const twistAt = (x: number) => Math.cos(k * 0.75 * x - t * twistSpeed * 2)

            // ribbon: a band whose thickness follows the twist (|cos|), drawn as one polygon
            const top: string[] = []
            const bot: string[] = []
            for (let x = -20; x <= w + 20; x += 8) {
                const y = yAt(x)
                const half = (ribbonWidth / 2) * Math.max(0.08, Math.abs(twistAt(x)))
                top.push(`${x},${(y - half).toFixed(1)}`)
                bot.unshift(`${x},${(y + half).toFixed(1)}`)
            }
            if (pathRef.current) pathRef.current.setAttribute("d", `M${top.join(" L")} L${bot.join(" L")} Z`)

            // cards ride the ribbon, moving left in a loop
            const loop = images.length * spacing
            const count = Math.ceil((w + spacing * 2) / loop) * images.length
            for (let i = 0; i < cardRefs.current.length; i++) {
                const el = cardRefs.current[i]
                if (!el) continue
                if (i >= count) {
                    el.style.display = "none"
                    continue
                }
                el.style.display = "block"
                let x = (i * spacing - offset) % (count * spacing)
                if (x < -spacing) x += count * spacing
                const cx = x + cardW / 2
                const y = yAt(cx)
                const slope = (yAt(cx + 1) - yAt(cx - 1)) / 2
                const angle = (Math.atan(slope) * 180) / Math.PI
                const tw = twistAt(cx)
                const sy = 0.35 + 0.65 * Math.abs(tw)
                el.style.transform = `translate(${x.toFixed(1)}px, ${(y - cardH / 2).toFixed(1)}px) rotate(${angle.toFixed(2)}deg) scaleY(${sy.toFixed(3)})`
                el.style.filter = `brightness(${(0.75 + 0.25 * Math.abs(tw)).toFixed(2)})`
            }
        }

        const loopLength = images.length * spacing || 1
        const tick = (now: number) => {
            // this frame has run, so no frame is pending until the next one is scheduled below
            raf = 0
            const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
            last = now
            if (!isStatic) {
                // wrap at one image cycle (cards repeat every loopLength) so the value stays small over long sessions
                offset = (offset + speed * dt) % loopLength
                t += dt
            }
            draw()
            if (visible && !isStatic) raf = requestAnimationFrame(tick)
        }
        // (re)start the loop; a no-op while a frame is already pending
        const start = () => {
            if (isStatic || raf) return
            last = performance.now()
            raf = requestAnimationFrame(tick)
        }

        draw()
        let io: IntersectionObserver | null = null
        if (!isStatic && typeof IntersectionObserver !== "undefined") {
            io = new IntersectionObserver(([e]) => {
                visible = e.isIntersecting
                if (visible) start()
            })
            io.observe(root)
        } else start()
        // after the tab was in the background, resume with a fresh clock instead of a jump
        const onVisibility = () => {
            if (document.visibilityState !== "visible") return
            last = performance.now()
            if (visible) start()
        }
        document.addEventListener("visibilitychange", onVisibility)
        const onResize = () => draw()
        window.addEventListener("resize", onResize)
        // redraw whenever the component itself changes size (also covers the first layout pass)
        const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => draw()) : null
        ro?.observe(root)
        const t0 = window.setTimeout(draw, 50)
        return () => {
            ro?.disconnect()
            window.clearTimeout(t0)
            if (raf) cancelAnimationFrame(raf)
            io?.disconnect()
            document.removeEventListener("visibilitychange", onVisibility)
            window.removeEventListener("resize", onResize)
        }
    }, [images.length, ribbonWidth, amplitude, wavelength, cardW, cardH, gap, speed, twistSpeed, isStatic])

    // enough cards to cover very wide screens (repeats the image list)
    const total = images.length * Math.max(2, Math.ceil(2600 / (images.length * spacing)))

    return (
        <div ref={rootRef} aria-hidden style={{ ...props.style, position: "relative", width: "100%", height: "100%", overflow: "hidden", pointerEvents: "none" }}>
            <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
                <path ref={pathRef} fill={ribbonColor} />
            </svg>
            {Array.from({ length: total }).map((_, i) => {
                const img = images[i % images.length]
                return (
                    <div
                        key={i}
                        ref={(el) => {
                            cardRefs.current[i] = el
                        }}
                        style={{
                            position: "absolute",
                            left: 0,
                            top: 0,
                            width: cardW,
                            height: cardH,
                            borderRadius: radius,
                            overflow: "hidden",
                            background: cardColor,
                            boxShadow: "0 8px 20px rgba(0,0,0,0.25)",
                            willChange: "transform",
                        }}
                    >
                        <img src={img?.src || IMG} srcSet={img?.srcSet} alt="" draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                    </div>
                )
            })}
        </div>
    )
}

addPropertyControls(RibbonMarquee, {
    images: { type: ControlType.Array, title: "Images", control: { type: ControlType.ResponsiveImage }, maxCount: 20 },
    ribbonColor: { type: ControlType.Color, title: "Ribbon", defaultValue: "#0A58D0" },
    cardColor: { type: ControlType.Color, title: "Card Placeholder", defaultValue: "#151515" },
    ribbonWidth: { type: ControlType.Number, title: "Ribbon Width", defaultValue: 70, min: 10, max: 200, step: 1, unit: "px" },
    amplitude: { type: ControlType.Number, title: "Wave Height", defaultValue: 70, min: 0, max: 200, step: 1, unit: "px" },
    wavelength: { type: ControlType.Number, title: "Wave Length", defaultValue: 900, min: 200, max: 2400, step: 10, unit: "px" },
    cardWidth: { type: ControlType.Number, title: "Card Width", defaultValue: 74, min: 30, max: 240, step: 1, unit: "px" },
    cardHeight: { type: ControlType.Number, title: "Card Height", defaultValue: 96, min: 30, max: 300, step: 1, unit: "px" },
    gap: { type: ControlType.Number, title: "Card Gap", defaultValue: 70, min: 0, max: 300, step: 1, unit: "px" },
    speed: { type: ControlType.Number, title: "Speed", defaultValue: 60, min: 0, max: 400, step: 1, unit: "px/s" },
    twistSpeed: { type: ControlType.Number, title: "Twist Speed", defaultValue: 0.6, min: 0, max: 3, step: 0.1 },
    radius: { type: ControlType.Number, title: "Card Radius", defaultValue: 6, min: 0, max: 30, step: 1, unit: "px" },
})
