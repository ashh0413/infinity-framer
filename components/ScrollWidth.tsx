import { forwardRef, useEffect, useRef, useState, type ComponentType } from "react"
import { useMotionTemplate, useMotionValue, useScroll, useTransform } from "framer-motion"

// Grows a section background with scroll: width goes 10% → 100% between "element top hits viewport
// bottom" and "element top hits viewport centre". Below 992px the background is simply full width.
export function withScrollWidth(Component): ComponentType {
    return forwardRef((props: any, forwardedRef) => {
        const ref = useRef<HTMLElement | null>(null)
        const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start center"] })
        const width = useTransform(scrollYProgress, [0, 1], ["10%", "100%"])
        const [full, setFull] = useState(false)

        useEffect(() => {
            if (typeof window === "undefined") return
            const mq = window.matchMedia("(max-width: 991px)")
            const update = () => setFull(mq.matches)
            update()
            mq.addEventListener("change", update)
            return () => mq.removeEventListener("change", update)
        }, [])

        const setRefs = (node: HTMLElement | null) => {
            ref.current = node
            if (typeof forwardedRef === "function") forwardedRef(node)
            else if (forwardedRef) (forwardedRef as any).current = node
        }

        return <Component {...props} ref={setRefs} style={{ ...props.style, width: full ? "100%" : width }} />
    })
}


/**
 * Companion to withScrollWidth for the content on top of that background: clips the content at the
 * background's right edge, so text only appears where the growing background already sits behind it.
 * Uses the same scroll range, measured on the section that holds both (the nearest clipping ancestor;
 * the background is pinned to its top-left). Below 992px the background is always full width, so
 * nothing is clipped there.
 */
function findSection(node: HTMLElement | null): HTMLElement | null {
    let el = node?.parentElement || null
    while (el && el !== document.body) {
        const ov = getComputedStyle(el).overflow
        if (ov === "hidden" || ov === "clip") return el
        el = el.parentElement
    }
    return node?.parentElement || null
}

export function withScrollWidthClip(Component): ComponentType {
    return forwardRef((props: any, forwardedRef) => {
        const ref = useRef<HTMLElement | null>(null)
        const sectionRef = useRef<HTMLElement | null>(null)
        const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start end", "start center"] })
        const [full, setFull] = useState(false)
        // pixels to hide on the right: content's right edge minus the background's right edge (10% → 100%)
        const hidden = useMotionValue(0)

        useEffect(() => {
            if (typeof window === "undefined") return
            const mq = window.matchMedia("(max-width: 991px)")
            const update = () => setFull(mq.matches)
            update()
            mq.addEventListener("change", update)
            let box = { left: 0, width: 0, section: 1 }
            const recompute = () => {
                const p = Math.min(1, Math.max(0, scrollYProgress.get()))
                const bgRight = box.section * (0.1 + 0.9 * p)
                hidden.set(Math.max(0, box.left + box.width - bgRight))
            }
            const measure = () => {
                const el = ref.current
                const sec = sectionRef.current
                if (!el || !sec) return
                const r = el.getBoundingClientRect()
                const sr = sec.getBoundingClientRect()
                box = { left: r.left - sr.left, width: r.width, section: sr.width || 1 }
                recompute()
            }
            measure()
            const unsub = scrollYProgress.on("change", recompute)
            const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null
            if (ro && ref.current) ro.observe(ref.current)
            if (ro && sectionRef.current) ro.observe(sectionRef.current)
            return () => {
                mq.removeEventListener("change", update)
                unsub()
                ro?.disconnect()
            }
        }, [])

        // generous top/bottom/left margins so shadows and hover pills outside the box are not cut off
        const clipPath = useMotionTemplate`inset(-300px ${hidden}px -300px -300px)`

        const setRefs = (node: HTMLElement | null) => {
            ref.current = node
            if (node) sectionRef.current = findSection(node)
            if (typeof forwardedRef === "function") forwardedRef(node)
            else if (forwardedRef) (forwardedRef as any).current = node
        }

        return <Component {...props} ref={setRefs} style={full ? props.style : { ...props.style, clipPath }} />
    })
}
