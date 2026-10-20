import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { cell, derived, view } from "./state";
import { NavigationContext } from "./router";

afterEach(cleanup);
describe("page lifetime", () => {
  it("updates a reused repository view and releases its subscriptions on unmount", async () => {
    const downloads = cell(1),
      events: string[] = [];
    const Repo = view(({ props, lifecycle }) => {
      const title = derived(() => `${props.name}: ${downloads.value}`);
      lifecycle.observe(
        () => props.name,
        () => events.push("repo changed"),
      );
      lifecycle.observe(downloads, () => events.push("download changed"));
      lifecycle.onDispose(() => events.push("disposed"));
      return () => <p>{title.value}</p>;
    });
    const navigation = { route: {}, registerLeave: () => () => {} };
    const tree = (name: string) => (
      <NavigationContext.Provider value={navigation}>
        <Repo name={name} />
      </NavigationContext.Provider>
    );
    const result = render(tree("first"));
    expect(screen.getByText("first: 1")).toBeTruthy();
    result.rerender(tree("second"));
    expect(screen.getByText("second: 1")).toBeTruthy();
    await act(async () => {
      downloads.value = 2;
    });
    expect(screen.getByText("second: 2")).toBeTruthy();
    result.unmount();
    await act(async () => {
      downloads.value = 3;
    });
    expect(events).toEqual(["repo changed", "download changed", "disposed"]);
  });
  it("keeps stable event handlers bound to the latest parent callback", () => {
    const events: string[] = [];
    const Child = view(({ emit }) => () => (
      <button onClick={() => emit("save", "file")}>Save</button>
    ));
    const navigation = { route: {}, registerLeave: () => () => {} };
    const result = render(
      <NavigationContext.Provider value={navigation}>
        <Child onSave={(value: string) => events.push("old " + value)} />
      </NavigationContext.Provider>,
    );
    result.rerender(
      <NavigationContext.Provider value={navigation}>
        <Child onSave={(value: string) => events.push("new " + value)} />
      </NavigationContext.Provider>,
    );
    screen.getByRole("button").click();
    expect(events).toEqual(["new file"]);
  });
});
