import { expect, it } from "vitest";
import { dailyActivity } from "./activity";
const now = Date.parse("2024-03-01T00:30:00Z");
const input = {
  commits_by_day: { "2024-02-23": 55, "2024-02-28": 3, "2024-03-01": 2 },
  users_by_day: {},
  repositories_by_day: { "2024-02-29": { model: 1, space: 2 } },
};
it("fills missing UTC days across leap day and discards the partial day at the start", () => {
  const data = dailyActivity(input, "commits", 7, now);
  expect(data.labels[0]).toBe("2024-02-24");
  expect(data.datasets[0].data).toEqual([0, 0, 0, 0, 3, 0, 2]);
  expect(data.total).toBe(5);
});
it.each([7, 30, 90])(
  "shares a %i-day axis including days with no signups or repositories",
  (days) => {
    const users = dailyActivity(input, "users", days, now);
    const repos = dailyActivity(input, "repositories", days, now);
    expect(users.labels).toHaveLength(days);
    expect(users.labels).toEqual(repos.labels);
    expect(users.total).toBe(0);
    expect(repos.total).toBe(3);
    expect(repos.datasets.map((s) => s.data.at(-2))).toEqual([1, 0, 2]);
  },
);
