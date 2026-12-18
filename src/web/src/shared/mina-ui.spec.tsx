// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";

const retired =
  /^El(?:Button|IconButton|Input|InputNumber|Select|Option|Checkbox|CheckboxGroup|Slider|Avatar|Card|Menu|MenuItem|Tabs|TabPane|Dialog|Drawer|Message|MessageBox|Dropdown|DropdownItem|DropdownMenu|Tooltip|Popover|Loading)$/;

it("业务页复用 Mina UI 已有控件", () => {
  const issues: string[] = [];
  for (const path of readdirSync("src", {
    recursive: true,
    encoding: "utf8",
  })) {
    if (!/\.[jt]sx?$/.test(path) || path.includes(".spec.")) continue;
    const source = ts.createSourceFile(
      path,
      readFileSync(join("src", path), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const report = (node: ts.Node) => {
      const pos = source.getLineAndCharacterOfPosition(node.getStart());
      issues.push(
        path + ":" + (pos.line + 1) + " " + node.getText().slice(0, 65),
      );
    };
    function inspect(node: ts.Node) {
      if (ts.isIdentifier(node) && retired.test(node.text)) report(node);
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText();
        const attr = (name: string) => {
          const value = node.attributes.properties.find(
            (a): a is ts.JsxAttribute =>
              ts.isJsxAttribute(a) && a.name.getText() === name,
          )?.initializer;
          const literal =
            value && ts.isJsxExpression(value) ? value.expression : value;
          return literal && ts.isStringLiteral(literal) ? literal.text : "";
        };
        // Mina UI 0.3.0 has no file picker, radio group or switch.
        if (
          tag === "select" ||
          (tag === "input" && !["radio", "file"].includes(attr("type"))) ||
          (tag === "button" && attr("role") !== "switch")
        )
          report(node);
      }
      ts.forEachChild(node, inspect);
    }
    inspect(source);
  }
  expect(issues).toEqual([]);
});

it("横向导航的选中线由 Mina UI 绘制", () => {
  const issues: string[] = [];
  for (const file of readdirSync("src", {
    recursive: true,
    encoding: "utf8",
  })) {
    if (!file.endsWith(".css") || file.includes("styles/element")) continue;
    const css = readFileSync(join("src", file), "utf8");
    for (const [, selector, rules] of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
      if (
        !/\.(?:mi-tab-(?:list|item|label)|[\w-]+-tabs|dataset-pane-switch)\b/.test(
          selector,
        )
      )
        continue;
      // The repository kind is a radio group and keeps native form semantics.
      if (selector.includes(".creation-kind-tabs")) continue;
      if (
        /\b(?:border-(?:bottom|block-end)(?:-[\w-]+)?|box-shadow|text-decoration|font-weight)\s*:/.test(
          rules,
        )
      ) {
        issues.push(file + " " + selector.trim());
      }
    }
  }
  expect(issues).toEqual([]);
});
