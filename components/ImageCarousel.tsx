import { addPropertyControls, ControlType, useIsStaticRenderer } from "framer"
import { animate, motion, useMotionValue } from "framer-motion"
import { useEffect, useRef, useState, type CSSProperties } from "react"

interface Slide {
    image?: { src: string; alt?: string }
    width: number
}

interface ImageCarouselProps {
    slides: Slide[]
    slideHeight: number
    placeholderColor: string
    gap: number
    radius: number
    interval: number
    speed: number
    style?: CSSProperties
}

/**
 * Image Carousel — slides of mixed widths, autoplay one slide
 * every few seconds, infinite loop, drag to move (with a drag cursor).
 *
 * @framerIntrinsicWidth 1200
 * @framerIntrinsicHeight 490
 *
 * @framerSupportedLayoutWidth any-prefer-fixed
 * @framerSupportedLayoutHeight auto
 */
export default function ImageCarousel(props: ImageCarouselProps) {
    const {
        slides = [
            { width: 380, image: { src: "https://framerusercontent.com/images/GfGkADagM4KEibNcIiRUWlfrR0.jpg" } },
            { width: 640, image: { src: "https://framerusercontent.com/images/aNsAT3jCvt4zglbWCUoFe33Q.jpg" } },
            { width: 380, image: { src: "https://framerusercontent.com/images/BYnxEV1zjYb9bhWh1IwBZ1ZoS60.jpg" } },
            { width: 640, image: { src: "https://framerusercontent.com/images/2uTNEj5aTl2K3NJaEFWMbnrA.jpg" } },
        ],
        slideHeight = 490,
        placeholderColor = "#F7F7F7",
        gap = 20,
        radius = 15,
        interval = 3,
        speed = 0.6,
    } = props
    // Framer passes its own `height` (e.g. "100%") to code components, so the slide height has its own name
    const height = typeof slideHeight === "number" ? slideHeight : 490

    const isStatic = useIsStaticRenderer()
    const count = slides.length
    // three copies so we can loop seamlessly in both directions
    const loop = [...slides, ...slides, ...slides]
    const offsets: number[] = []
    let acc = 0
    loop.forEach((s) => {
        offsets.push(acc)
        acc += (s.width || 380) + gap
    })
    const setWidth = slides.reduce((a, s) => a + (s.width || 380) + gap, 0)

    const x = useMotionValue(-offsets[count] || 0)
    const [index, setIndex] = useState(count) // start on the middle copy
    const dragging = useRef(false)
    const [hover, setHover] = useState(false)

    const goTo = (i: number) => {
        let target = i
        animate(x, -offsets[target], { duration: speed, ease: [0.25, 0.1, 0.25, 1] }).then(() => {
            // wrap back into the middle copy without a visible jump
            if (target >= count * 2) {
                target -= count
                x.set(-offsets[target])
            } else if (target < count) {
                target += count
                x.set(-offsets[target])
            }
            setIndex(target)
        })
        setIndex(target)
    }

    // autoplay: one slide every `interval` seconds (keeps going on hover)
    useEffect(() => {
        if (isStatic || count === 0) return
        const t = window.setInterval(() => {
            if (!dragging.current) goTo(index + 1)
        }, interval * 1000)
        return () => window.clearInterval(t)
    }, [index, interval, count, isStatic])

    const onDragEnd = (_: any, info: { offset: { x: number }; velocity: { x: number } }) => {
        dragging.current = false
        const current = -x.get()
        // snap to the nearest slide start in the drag direction
        let nearest = index
        let best = Infinity
        offsets.forEach((o, i) => {
            const d = Math.abs(o - current)
            if (d < best) {
                best = d
                nearest = i
            }
        })
        if (Math.abs(info.velocity.x) > 300) nearest = info.velocity.x < 0 ? Math.max(nearest, index + 1) : Math.min(nearest, index - 1)
        goTo(Math.max(0, Math.min(loop.length - 1, nearest)))
    }

    return (
        <div
            // clip only on the left (slides overflow to the right edge of the page)
            style={{ ...props.style, position: "relative", width: "100%", height, overflow: "visible", clipPath: "inset(-20px -100vw -20px 0)" }}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
        >
            <motion.div
                drag={isStatic ? false : "x"}
                dragMomentum={false}
                onDragStart={() => (dragging.current = true)}
                onDragEnd={onDragEnd}
                style={{
                    x,
                    display: "flex",
                    gap,
                    height,
                    width: acc,
                    cursor: hover ? "grab" : "default",
                    touchAction: "pan-y",
                }}
                whileTap={{ cursor: "grabbing" }}
            >
                {loop.map((s, i) => (
                    <div
                        key={i}
                        aria-hidden={i < count || i >= count * 2}
                        style={{
                            flex: "0 0 auto",
                            width: s.width || 380,
                            height,
                            borderRadius: radius,
                            overflow: "hidden",
                            backgroundColor: placeholderColor,
                        }}
                    >
                        {s.image?.src && (
                            <img
                                src={s.image.src}
                                alt={s.image.alt || ""}
                                draggable={false}
                                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", pointerEvents: "none" }}
                            />
                        )}
                    </div>
                ))}
            </motion.div>
        </div>
    )
}

addPropertyControls(ImageCarousel, {
    slides: {
        type: ControlType.Array,
        title: "Slides",
        control: {
            type: ControlType.Object,
            controls: {
                image: { type: ControlType.ResponsiveImage, title: "Image" },
                width: { type: ControlType.Number, title: "Width", defaultValue: 380, min: 120, max: 1200, step: 10, unit: "px" },
            },
        },
        defaultValue: [{ width: 380 }, { width: 640 }, { width: 380 }, { width: 640 }],
        maxCount: 20,
    },
    placeholderColor: { type: ControlType.Color, title: "Placeholder", defaultValue: "#F7F7F7" },
    slideHeight: { type: ControlType.Number, title: "Slide Height", defaultValue: 490, min: 150, max: 900, step: 10, unit: "px" },
    gap: { type: ControlType.Number, title: "Gap", defaultValue: 20, min: 0, max: 80, step: 1, unit: "px" },
    radius: { type: ControlType.Number, title: "Radius", defaultValue: 15, min: 0, max: 60, step: 1, unit: "px" },
    interval: { type: ControlType.Number, title: "Autoplay", defaultValue: 3, min: 1, max: 10, step: 0.5, unit: "s" },
    speed: { type: ControlType.Number, title: "Speed", defaultValue: 0.6, min: 0.2, max: 2, step: 0.1, unit: "s" },
})
