const svgNamespace = "http://www.w3.org/2000/svg";
const coordinate = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi;
const elements = new Set(["g", "path", "defs", "linearGradient", "stop"]);
const steps = 16;
const turn = Math.PI * 2;

function curveFrames(path, width, height, layerPhase) {
  const values = path.match(coordinate)?.map(Number);
  const commands = path.split(coordinate);
  if (
    !values ||
    values.length % 2 ||
    commands.some((part) => /[^MC,\s]/.test(part))
  ) {
    throw new Error("流线需要使用 Figma 导出的三次贝塞尔路径");
  }

  const points = [];
  for (let i = 0; i < values.length; i += 2) {
    const [x, y] = [values[i], values[i + 1]];
    const position = Math.min(1, Math.max(0, x / width));
    // 固定两端，沿波形传递弯曲和线间距的变化。
    const envelope = Math.sin(Math.PI * position) ** 2;
    const bendPhase = layerPhase - 6.25 * position;
    const spreadPhase = layerPhase + 4.5 * position;
    points.push({ x, y, envelope, bendPhase, spreadPhase });
  }

  const frames = [path];
  for (let step = 1; step < steps; step++) {
    const t = (turn * step) / steps;
    let frame = commands[0];
    for (const [index, point] of points.entries()) {
      const { x, y, envelope, bendPhase, spreadPhase } = point;
      const bend = Math.sin(t + bendPhase) - Math.sin(bendPhase);
      const spread = Math.cos(t + spreadPhase) - Math.cos(spreadPhase);
      const side = Math.cos(t + bendPhase) - Math.cos(bendPhase);
      const dx = width * 0.011 * envelope * side;
      const dy =
        envelope * (height * 0.052 * bend + (y - height / 2) * 0.12 * spread);
      frame +=
        (x + dx).toFixed(3) +
        (commands[2 * index + 1] || " ") +
        (y + dy).toFixed(3) +
        commands[2 * index + 2];
    }
    frames.push(frame);
  }
  frames.push(path);
  return frames.join(";");
}

export function animatedWave(source, layer, prefix) {
  const documentSvg = new DOMParser().parseFromString(source, "image/svg+xml");
  const svg = documentSvg.documentElement;
  if (
    svg.namespaceURI !== svgNamespace ||
    svg.localName !== "svg" ||
    [...svg.querySelectorAll("*")].some((node) => !elements.has(node.localName))
  ) {
    throw new Error("无法读取流线矢量");
  }

  const [, , width, height] = (svg.getAttribute("viewBox") || "")
    .trim()
    .split(/\s+/)
    .map(Number);
  if (!(width > 0 && height > 0)) throw new Error("流线缺少有效的画布尺寸");
  const ids = new Map();
  for (const node of svg.querySelectorAll("[id]:not(linearGradient)")) {
    node.removeAttribute("id");
  }
  for (const gradient of svg.querySelectorAll("linearGradient[id]")) {
    const previous = gradient.id;
    gradient.id = prefix + "-" + layer + "-" + ids.size;
    ids.set(previous, gradient.id);
  }

  const layerPhase = layer === "secondary" ? 0.9 : 0;
  for (const path of svg.querySelectorAll("path[d]")) {
    const reference = path.getAttribute("stroke")?.match(/^url\(#(.+)\)$/)?.[1];
    if (ids.has(reference))
      path.setAttribute("stroke", "url(#" + ids.get(reference) + ")");
    const animation = documentSvg.createElementNS(svgNamespace, "animate");
    animation.setAttribute("attributeName", "d");
    animation.setAttribute(
      "values",
      curveFrames(path.getAttribute("d"), width, height, layerPhase),
    );
    animation.setAttribute("dur", "24s");
    animation.setAttribute("repeatCount", "indefinite");
    path.append(animation);
  }
  const wrapper = document.createElement("div");
  wrapper.className = "home-flow-layer home-flow-" + layer;
  wrapper.append(document.importNode(svg, true));
  return wrapper;
}
