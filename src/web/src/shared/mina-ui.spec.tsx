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
        // Mina UI alpha.1 has no file picker, radio group or switch.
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
