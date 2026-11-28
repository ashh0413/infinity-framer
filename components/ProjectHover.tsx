import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"
import { motion, useInView, useMotionValue, useSpring } from "framer-motion"
import { useEffect, useRef, useState, type CSSProperties } from "react"

interface ProjectHoverProps {
    title: string
    revealColor: string
    reveal: boolean
    fontSize: number
    textColor: string
    pillColor: string
    style?: CSSProperties
}

/**
 * Project Hover — overlay for a portfolio card: a reveal where a dark panel
 * wipes off top → bottom when the card scrolls in, and a cursor caption (a white pill with the title follows the cursor on hover).
 * Place it absolutely over the card image (top/right/bottom/left 0).
 *
 * @framerIntrinsicWidth 400
 * @framerIntrinsicHeight 500
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight any-prefer-fixed
 */
export default function ProjectHover(props: ProjectHoverProps) {
    const { title = "Studio cascade", revealColor = "#151515", reveal = true, fontSize = 24, textColor = "#151515", pillColor = "#FFFFFF" } = props
    const isStatic = useIsStaticRenderer()
    const ref = useRef<HTMLDivElement>(null)
    const pillRef = useRef<HTMLDivElement>(null)
    const inView = useInView(ref, { once: true, amount: 0.2 })
    const [hover, setHover] = useState(false)
    const x = useMotionValue(20)
    const y = useMotionValue(20)
    const sx = useSpring(x, { stiffness: 500, damping: 40 })
    const sy = useSpring(y, { stiffness: 500, damping: 40 })

    // listen on the card (the parent), so the overlay never blocks the card's link
    useEffect(() => {
        const el = ref.current?.parentElement
        if (!el || isStatic) return
        // place the pill next to the cursor, but keep it fully inside the card:
        // it flips to the other side of the cursor near the right/bottom edge and never crosses an edge
        const place = (e: MouseEvent) => {
            const r = el.getBoundingClientRect()
            const pw = pillRef.current?.offsetWidth || 0
            const ph = pillRef.current?.offsetHeight || 0
            const mx = e.clientX - r.left
            const my = e.clientY - r.top
            const pad = 12
            let px = mx + 20
            if (px + pw > r.width - pad) px = mx - pw - 20
            let py = my + 20
            if (py + ph > r.height - pad) py = my - ph - 20
            px = Math.min(Math.max(pad, px), Math.max(pad, r.width - pw - pad))
            py = Math.min(Math.max(pad, py), Math.max(pad, r.height - ph - pad))
            return [px, py]
        }
        const move = (e: MouseEvent) => {
            const [px, py] = place(e)
            x.set(px)
            y.set(py)
        }
        const enter = (e: MouseEvent) => {
            const [px, py] = place(e)
            x.jump(px)
            y.jump(py)
            setHover(true)
        }
        const leave = () => setHover(false)
        el.addEventListener("mousemove", move)
        el.addEventListener("mouseenter", enter)
        el.addEventListener("mouseleave", leave)
        return () => {
            el.removeEventListener("mousemove", move)
            el.removeEventListener("mouseenter", enter)
            el.removeEventListener("mouseleave", leave)
        }
    }, [isStatic])

    return (
        <div ref={ref} aria-hidden style={{ ...props.style, position: "relative", width: "100%", height: "100%", pointerEvents: "none" }}>
            {reveal && !isStatic && (
                <>
                    {/* the image starts faded and comes up to full strength once the panel slides off */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={inView ? { opacity: [0, 0.75, 0.75, 0] } : { opacity: 0 }}
                        transition={{ duration: 2.1, times: [0, 0.01, 0.38, 1], ease: "easeOut" }}
                        style={{ position: "absolute", inset: 0, background: pillColor, borderRadius: "inherit", zIndex: 1 }}
                    />
                    {/* the panel drops in from the top to cover the image, then slides off downward */}
                    <motion.div
                        initial={{ scaleY: 0, transformOrigin: "50% 0%" }}
                        animate={
                            inView
                                ? { scaleY: [0, 1, 1, 0], transformOrigin: ["50% 0%", "50% 0%", "50% 100%", "50% 100%"] }
                                : { scaleY: 0 }
                        }
                        transition={{ duration: 1.4, times: [0, 0.45, 0.46, 1], ease: [0.77, 0, 0.175, 1] }}
                        style={{ position: "absolute", inset: 0, background: revealColor, borderRadius: "inherit", zIndex: 2 }}
                    />
                </>
            )}
            {!isStatic && (
            <motion.div
                ref={pillRef}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: hover ? 1 : 0, scale: hover ? 1 : 0.9 }}
                transition={{ duration: 0.25 }}
                style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    x: sx,
                    y: sy,
                    zIndex: 9,
                    background: pillColor,
                    borderRadius: 100,
                    padding: "10px 35px",
                    whiteSpace: "nowrap",
                    fontFamily: '"Roboto", "Roboto Placeholder", sans-serif',
                    fontSize,
                    lineHeight: 1.4,
                    color: textColor,
                }}
            >
                {title}
            </motion.div>
            )}
        </div>
    )
}

addPropertyControls(ProjectHover, {
    title: { type: ControlType.String, title: "Title", defaultValue: "Studio cascade" },
    reveal: { type: ControlType.Boolean, title: "Reveal", defaultValue: true },
    revealColor: { type: ControlType.Color, title: "Reveal Color", defaultValue: "#151515", hidden: (p) => !p.reveal },
    fontSize: { type: ControlType.Number, title: "Font Size", defaultValue: 24, min: 12, max: 40, step: 1, unit: "px" },
    textColor: { type: ControlType.Color, title: "Text", defaultValue: "#151515" },
    pillColor: { type: ControlType.Color, title: "Pill", defaultValue: "#FFFFFF" },
})
