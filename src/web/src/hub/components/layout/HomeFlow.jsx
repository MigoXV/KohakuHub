import { useEffect, useId, useRef } from "react";
import { observer } from "mobx-react-lite";
import { useThemeStore } from "@shared/theme";
import { animatedWave } from "./homeFlowMotion";
import "./HomeFlow.css";

const assetRoot = "/images/figma/home-flow";
const layers = ["main", "secondary"];
const mobileQuery = "(max-width: 767px)";

export default observer(function HomeFlow() {
  const theme = useThemeStore().isDark ? "abyssus" : "vallum";
  const motionHost = useRef(null);
  const prefix = useId().replace(/[^a-z0-9-]/gi, "");

  useEffect(() => {
    const host = motionHost.current;
    const mobile = window.matchMedia(mobileQuery);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let controller;

    async function updateMotion() {
      controller?.abort();
      host.replaceChildren();
      if (reducedMotion.matches) return;

      const request = new AbortController();
      controller = request;
      const size = mobile.matches ? "mobile" : "desktop";
      try {
        const waves = await Promise.all(
          layers.map(async (layer) => {
            const response = await fetch(
              `${assetRoot}/${size}-${theme}-${layer}.svg`,
              {
                signal: request.signal,
              },
            );
            if (!response.ok) throw new Error("无法加载流线路径");
            return animatedWave(await response.text(), layer, prefix);
          }),
        );
        if (!request.signal.aborted) host.replaceChildren(...waves);
      } catch {
        // 读取或矢量解析失败时保留原始静态画面。
      }
    }

    void updateMotion();
    mobile.addEventListener("change", updateMotion);
    reducedMotion.addEventListener("change", updateMotion);
    return () => {
      controller?.abort();
      mobile.removeEventListener("change", updateMotion);
      reducedMotion.removeEventListener("change", updateMotion);
      host.replaceChildren();
    };
  }, [theme, prefix]);

  return (
    <div className="home-flow" aria-hidden="true">
      <div className="home-flow-motion" ref={motionHost} />
      <div className="home-flow-static">
        {layers.map((layer) => (
          <picture key={layer} className={`home-flow-layer home-flow-${layer}`}>
            <source
              media={mobileQuery}
              srcSet={`${assetRoot}/mobile-${theme}-${layer}.svg`}
            />
            <img src={`${assetRoot}/desktop-${theme}-${layer}.svg`} alt="" />
          </picture>
        ))}
      </div>
    </div>
  );
});
