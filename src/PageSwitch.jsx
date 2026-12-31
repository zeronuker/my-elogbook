import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motionMs, playInner } from "@brand/motion";
import { pageMs } from "./pageMs";

// A page move (DESIGN.md 7.1): the old page leaves, then the new one enters. `pageKey` says which page
// `children` is; `order` decides the direction. While the old page leaves, its last content is held.
// `appear` also animates the first entry; `onSwap(element)` runs as the new page takes over.
// `inWindow` is a tab inside a window, not a page: same order, but it follows Animations (style and speed).
// `easeHeight` is for a window that fits its content; not for a scrolling list, where it would move the scroll.
export default function PageSwitch({ pageKey, order = [], pageStyle, inWindow = false, easeHeight = false, appear = false, className = "", style, onSwap, children, ...rest }) {
  const [page, setPage] = useState(() => ({ key: pageKey, children, entering: appear && !!pageMs(), dir: 1 }));
  const leaving = pageKey !== page.key;
  const dir = leaving ? (order.indexOf(pageKey) > order.indexOf(page.key) ? 1 : -1) : page.dir;
  const wait = inWindow ? motionMs : pageMs;
  const latest = useRef(null);
  const el = useRef(null);
  const swapped = useRef(page.key);

  // Keep the shown page's content up to date (state adjusted during render, so nothing lags a frame).
  if (!leaving && page.children !== children) setPage({ ...page, children });
  // With the motion off there is nothing to wait for.
  if (leaving && !wait()) setPage({ key: pageKey, children, entering: false, dir });

  useLayoutEffect(() => { latest.current = { key: pageKey, children, entering: true, dir }; });
  // One timer per exit: quick clicks don't restart it, they just change where it lands.
  useEffect(() => {
    if (!leaving) return undefined;
    const t = setTimeout(() => setPage(latest.current), wait());
    return () => clearTimeout(t);
  }, [leaving, wait]);
  useLayoutEffect(() => {
    if (swapped.current === page.key) return;
    swapped.current = page.key;
    onSwap?.(el.current);
  }, [page.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // Runs on every start of a move, swap and change of mind (back to the tab that was leaving).
  const played = useRef(`${page.key} false`);
  const tall = useRef(0); // a leaving tab's height
  useLayoutEffect(() => {
    const now = `${page.key} ${leaving}`;
    if (played.current === now) return;
    played.current = now;
    if (!inWindow) return;
    // the new tab's height eases in from the old one's, so a window that fits its content doesn't jump
    if (leaving) tall.current = easeHeight ? el.current.offsetHeight : 0;
    else if (tall.current && tall.current !== el.current.offsetHeight) {
      el.current.animate?.([{ height: `${tall.current}px`, overflow: "clip" }, { height: `${el.current.offsetHeight}px`, overflow: "clip" }],
        { duration: motionMs(), easing: "ease" });
    }
    playInner(el.current, !leaving);
  }, [page.key, leaving, inWindow, easeHeight]);

  const look = `elb-page elb-anim-${["slide", "rise", "fade"].includes(pageStyle) ? pageStyle : "slide"}`;
  const moving = inWindow ? "" : leaving ? `${look} elb-leaving` : page.entering ? look : "";
  return (
    <div {...rest} ref={el} className={[className, moving].filter(Boolean).join(" ")} style={{ ...style, "--dir": dir, ...(inWindow && leaving && { pointerEvents: "none" }) }}
      // The class goes once the page has arrived, so rows added later don't replay it.
      // The exit's own end event can land after the swap: it must not cancel the entrance.
      onAnimationEnd={(e) => { if (e.target === e.currentTarget && !leaving && !e.animationName.endsWith("-out")) setPage((p) => ({ ...p, entering: false })); }}>
      {leaving ? page.children : children}
    </div>
  );
}
