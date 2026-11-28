import { forwardRef, useEffect, useRef, useState, type ComponentType } from "react"
import { animate, useMotionValue, useTransform } from "framer-motion"

// Scroll-linked effects. Each export maps the element's scroll progress straight to a style,
// so it plays forwards and backwards.

type Range = [string, string]
const VIEW_THROUGH: Range = ["start end", "end start"] // bottom-top → top-bottom
const TO_CENTER: Range = ["start end", "start center"] // bottom-top → center-top


/**
 * Element scroll progress (0…1) computed from its on-screen position. Listens to scroll events from
 * any container in capture phase, so it works on the live site and in Framer Preview (where the page
 * can scroll inside a wrapper and window-based scroll tracking stays at 0).
 */
function useScrollProgress(ref, range: Range) {
    const mv = useMotionValue(0)
    useEffect(() => {
        if (typeof window === "undefined") return
        let raf = 0
        let cur = -1
        const read = () => {
            const el = ref.current
            if (!el) return cur
            const vh = window.innerHeight || 1
            const r = el.getBoundingClientRect()
            let v = 0
            if (range === VIEW_THROUGH) v = (vh - r.top) / (vh + r.height)
            else if (range === TO_CENTER) v = (vh - r.top) / (vh * 0.5)
            else v = (vh - r.top) / (vh * 0.55)
            return Math.min(1, Math.max(0, v))
        }
        // glide toward the scroll position each frame so wheel steps don't jump
        const measure = () => {
            raf = 0
            const target = read()
            if (cur < 0) cur = target
            cur += (target - cur) * 0.09
            if (Math.abs(target - cur) < 0.0005) cur = target
            mv.set(cur)
            if (cur !== target) raf = requestAnimationFrame(measure)
        }
        const onScroll = () => {
            if (!raf) raf = requestAnimationFrame(measure)
        }
        measure()
        const t = window.setTimeout(measure, 300)
        document.addEventListener("scroll", onScroll, { capture: true, passive: true })
        window.addEventListener("resize", onScroll)
        return () => {
            document.removeEventListener("scroll", onScroll, { capture: true } as any)
            window.removeEventListener("resize", onScroll)
            window.clearTimeout(t)
            if (raf) cancelAnimationFrame(raf)
        }
    }, [range])
    return mv
}
const FLY: Range = ["start end", "start 0.45"]

function useMerged(forwardedRef) {
    const ref = useRef<HTMLElement | null>(null)
    const set = (node: HTMLElement | null) => {
        ref.current = node
        if (typeof forwardedRef === "function") forwardedRef(node)
        else if (forwardedRef) forwardedRef.current = node
    }
    return [ref, set] as const
}

function useBelow(px: number) {
    const [below, setBelow] = useState(false)
    useEffect(() => {
        if (typeof window === "undefined") return
        const mq = window.matchMedia(`(max-width: ${px}px)`)
        const update = () => setBelow(mq.matches)
        update()
        mq.addEventListener("change", update)
        return () => mq.removeEventListener("change", update)
    }, [px])
    return below
}

/** About page title blob: transform: scale(0.5) → scale(1.2) */
export function withScaleUp(Component): ComponentType {
    return forwardRef((props: any, fwd) => {
        const [ref, set] = useMerged(fwd)
        const scrollYProgress = useScrollProgress(ref, VIEW_THROUGH)
        const scale = useTransform(scrollYProgress, [0, 1], [0.5, 1.2])
        return <Component {...props} ref={set} style={{ ...props.style, scale }} />
    })
}

/** Big background text: translate3d(-50px) → translate3d(50px) */
export function withDriftX(Component): ComponentType {
    return forwardRef((props: any, fwd) => {
        const [ref, set] = useMerged(fwd)
        const scrollYProgress = useScrollProgress(ref, VIEW_THROUGH)
        const x = useTransform(scrollYProgress, [0, 1], [-50, 50])
        return <Component {...props} ref={set} style={{ ...props.style, x }} />
    })
}

/** Wide image: width 54% → 92% (full width below 992px, like lg-no-border-radius) */
export function withWidthGrow(Component): ComponentType {
    return forwardRef((props: any, fwd) => {
        const [ref, set] = useMerged(fwd)
        const below = useBelow(991)
        const scrollYProgress = useScrollProgress(ref, TO_CENTER)
        const width = useTransform(scrollYProgress, [0, 1], ["54%", "92%"])
        return <Component {...props} ref={set} style={{ ...props.style, width: below ? "100%" : width }} />
    })
}

/** Side team cards: scale(1) translateY(-30px) → scale(0.8) translateY(30px) */
export function withTeamSide(Component): ComponentType {
    return forwardRef((props: any, fwd) => {
        const [ref, set] = useMerged(fwd)
        const scrollYProgress = useScrollProgress(ref, VIEW_THROUGH)
        const scale = useTransform(scrollYProgress, [0, 1], [1, 0.8])
        const y = useTransform(scrollYProgress, [0, 1], [-30, 30])
        return <Component {...props} ref={set} style={{ ...props.style, scale, y }} />
    })
}

/** Middle team card: scale(1) → scale(1.2) */
export function withTeamMiddle(Component): ComponentType {
    return forwardRef((props: any, fwd) => {
        const [ref, set] = useMerged(fwd)
        const scrollYProgress = useScrollProgress(ref, VIEW_THROUGH)
        const scale = useTransform(scrollYProgress, [0, 1], [1, 1.2])
        return <Component {...props} ref={set} style={{ ...props.style, scale }} />
    })
}

/** Contact office columns: translateY(50px) → translateY(-50px) (desktop only) */
export function withFloatUp(Component): ComponentType {
    return forwardRef((props: any, fwd) => {
        const [ref, set] = useMerged(fwd)
        const below = useBelow(991)
        const scrollYProgress = useScrollProgress(ref, VIEW_THROUGH)
        const y = useTransform(scrollYProgress, [0, 1], [50, -50])
        return <Component {...props} ref={set} style={{ ...props.style, y: below ? 0 : y }} />
    })
}

/** Contact middle office column: translateY(-50px) → translateY(50px) */
export function withFloatDown(Component): ComponentType {
    return forwardRef((props: any, fwd) => {
        const [ref, set] = useMerged(fwd)
        const below = useBelow(991)
        const scrollYProgress = useScrollProgress(ref, VIEW_THROUGH)
        const y = useTransform(scrollYProgress, [0, 1], [-50, 50])
        return <Component {...props} ref={set} style={{ ...props.style, y: below ? 0 : y }} />
    })
}

// "Who we are" photos: cards that fly down from the hero band and land in the grid.
// Starts above, small, twisted like a band card; settles flat as the section scrolls in.
function useFlyIn(ref, fromX: number, fromRotZ: number, fromRotY: number) {
    const scrollYProgress = useScrollProgress(ref, FLY)
    const p = scrollYProgress
    return {
        x: useTransform(p, [0, 1], [fromX, 0]),
        y: useTransform(p, [0, 1], [-320, 0]),
        rotateZ: useTransform(p, [0, 1], [fromRotZ, 0]),
        rotateY: useTransform(p, [0, 1], [fromRotY, 0]),
        scale: useTransform(p, [0, 1], [0.55, 1]),
        opacity: useTransform(p, [0, 0.25], [0, 1]),
        transformPerspective: 1200,
    }
}

// explicit resting values: removing animated style keys would leave the last animated value behind
const REST = { x: 0, y: 0, rotateZ: 0, rotateY: 0, scale: 1, opacity: 1 }

/** Left "Who we are" photo: flies in from the upper right */
export function withFlyInLeft(Component): ComponentType {
    return forwardRef((props: any, fwd) => {
        const [ref, set] = useMerged(fwd)
        const below = useBelow(809)
        const s = useFlyIn(ref, 160, -18, 40)
        return <Component {...props} ref={set} style={below ? { ...props.style, ...REST } : { ...props.style, ...s }} />
    })
}

/** Right "Who we are" photo: flies in from the upper left */
export function withFlyInRight(Component): ComponentType {
    return forwardRef((props: any, fwd) => {
        const [ref, set] = useMerged(fwd)
        const below = useBelow(809)
        const s = useFlyIn(ref, -180, 14, -40)
        return <Component {...props} ref={set} style={below ? { ...props.style, ...REST } : { ...props.style, ...s }} />
    })
}


/**
 * Floating button that steps out of the way while the visitor scrolls: it slides down and fades out
 * as soon as scrolling starts, and comes back once scrolling has stopped for a moment. Listens to
 * scroll events from any container in capture phase, so it also works in Framer Preview.
 */
export function withHideWhileScrolling(Component): ComponentType {
    return forwardRef((props: any, fwd) => {
        const opacity = useMotionValue(1)
        const y = useMotionValue(0)
        const [hidden, setHidden] = useState(false)
        useEffect(() => {
            if (typeof window === "undefined") return
            let timer = 0
            let isHidden = false
            const show = () => {
                isHidden = false
                setHidden(false)
                animate(opacity, 1, { duration: 0.35, ease: [0.22, 1, 0.36, 1] })
                animate(y, 0, { duration: 0.35, ease: [0.22, 1, 0.36, 1] })
            }
            const onScroll = () => {
                if (!isHidden) {
                    isHidden = true
                    setHidden(true)
                    animate(opacity, 0, { duration: 0.2, ease: "easeOut" })
                    animate(y, 24, { duration: 0.2, ease: "easeOut" })
                }
                window.clearTimeout(timer)
                timer = window.setTimeout(show, 450)
            }
            window.addEventListener("scroll", onScroll, { capture: true, passive: true })
            return () => {
                window.removeEventListener("scroll", onScroll, { capture: true } as any)
                window.clearTimeout(timer)
            }
        }, [])
        return <Component {...props} ref={fwd} style={{ ...props.style, opacity, y, pointerEvents: hidden ? "none" : undefined }} />
    })
}
