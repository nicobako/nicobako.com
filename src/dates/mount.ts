import {
  FORMAT_COLUMNS,
  FORMAT_TAGS,
  explorerView,
  type CalendarWeek,
  type ExplorerState,
  type ExplorerView,
  type Viz,
} from "./explorer.ts";

/**
 * The browser side of `components/DateExplorer.astro`: redraw an explorer in place.
 *
 * An embedded explorer never needs this — it is built at build time and its cells are
 * links to the explorer's page. It is for that page, which renders the component once and
 * hands this every move, so what it shows is always the component's view.
 *
 * Each `data-part` of the component is emptied and refilled from `explorerView`, built
 * here with `document.createElement` to the same shape as the component's template. Keep
 * the two in step: the class names are what the component's styles read.
 *
 * Returns the view, so the page can title itself and find its way up and down.
 */
export function redrawExplorer(
  root: HTMLElement,
  state: ExplorerState,
  zone: string,
): ExplorerView {
  const view = explorerView(state, zone);
  root.dataset.zone = zone;
  const part = (name: string) => root.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
  const fill = (name: string, ...children: Child[]) => part(name).replaceChildren(...nodes(children));

  fill(
    "crumbs",
    ...view.crumbs.flatMap((crumb, index) => [
      index > 0 ? h("i", { "aria-hidden": "true" }, "›") : null,
      h(
        "a",
        {
          class: `${crumb.current ? "on" : ""}${crumb.finer ? " fine" : ""}`,
          href: crumb.href,
          "aria-current": crumb.current ? "page" : null,
        },
        h("small", {}, crumb.name),
        h("code", {}, crumb.code),
      ),
    ]),
  );

  part("level").textContent = view.levelName;
  part("code").textContent = view.code;
  part("desc").textContent = view.description;

  const stepLink = (href: string | null, label: string, step: string, text: string) =>
    h(
      "a",
      {
        href,
        "aria-disabled": href === null ? "true" : null,
        "aria-label": label,
        "data-step": step,
      },
      text,
    );
  const levelWord = view.levelName.toLowerCase();
  fill(
    "nav",
    stepLink(view.prev, `Previous ${levelWord}`, "prev", "← Prev"),
    stepLink(view.next, `Next ${levelWord}`, "next", "Next →"),
    view.up && h("a", { class: "up", href: view.up.href, "data-step": "up" }, view.up.label),
  );

  fill(
    "facts",
    ...view.facts.map((fact) => h("div", {}, h("b", {}, fact.value), h("span", {}, fact.label))),
  );

  part("viz-title").textContent = view.vizTitle;
  part("viz-hint").textContent = view.vizHint;
  fill("viz", ...vizNodes(view.viz));

  part("formats-title").textContent = view.formatsTitle;
  fill(
    "formats",
    ...view.formats.map((format) =>
      h(
        "tr",
        {},
        h(
          "td",
          { "data-label": FORMAT_COLUMNS[0] },
          h("b", {}, format.name),
          format.tag && h("span", { class: "tag" }, FORMAT_TAGS[format.tag]),
          format.note && h("small", {}, format.note),
        ),
        h("td", { "data-label": FORMAT_COLUMNS[1] }, copyButton(format.extended)),
        h(
          "td",
          { "data-label": FORMAT_COLUMNS[2] },
          format.basic === null ? h("span", { class: "na" }, "None") : copyButton(format.basic),
        ),
      ),
    ),
  );

  return view;
}

const copyButton = (value: string) =>
  h("button", { class: "dx-cp", type: "button", "data-cp": value }, value);

const on = (base: string, current: boolean) => (current ? `${base} on`.trim() : base);

function vizNodes(viz: Viz): Child[] {
  switch (viz.kind) {
    case "century":
      return [
        h(
          "div",
          { class: "dx-cg" },
          ...viz.rows.map((row) =>
            h(
              "div",
              { class: "dx-cr" },
              h(
                "a",
                { class: on("dx-dl", row.decade.current), href: row.decade.href },
                row.decade.code,
                h("small", {}, row.decade.years),
              ),
              ...row.years.map((year) =>
                h(
                  "a",
                  {
                    class: on(`dx-yr${year.leap ? " lp" : ""}${year.w53 ? " w53" : ""}`, year.current),
                    href: year.href,
                    "aria-label": year.label,
                  },
                  year.short,
                ),
              ),
            ),
          ),
        ),
        h(
          "p",
          { class: "dx-note" },
          `${viz.note} `,
          h("span", { class: "k" }),
          ` ${viz.legend.leap} \u00a0 `,
          h("span", { class: "u" }),
          ` ${viz.legend.w53}`,
        ),
      ];

    case "decade":
      return [
        h(
          "div",
          { class: "dx-dg" },
          ...viz.years.map((year) =>
            h(
              "a",
              { class: on("dx-dc", year.current), href: year.href },
              h("b", {}, year.year),
              h("span", {}, year.days),
              h("span", { class: year.w53 ? "w" : null }, year.weeks),
              h("span", {}, year.starts),
            ),
          ),
        ),
      ];

    case "year":
      return viz.quarters.map((quarter) =>
        h(
          "div",
          { class: "dx-qrow" },
          h(
            "a",
            { class: on("dx-qlab", quarter.current), href: quarter.href },
            quarter.name,
            h("small", {}, quarter.code),
          ),
          h(
            "div",
            { class: "dx-qm" },
            ...quarter.months.map((month) =>
              h(
                "div",
                {},
                h("a", { class: on("dx-mh", month.current), href: month.href }, month.name),
                calendar(month.weeks, false),
              ),
            ),
          ),
        ),
      );

    case "quarter":
      return [
        h(
          "div",
          { class: "dx-qh" },
          ...viz.months.map((month, i) =>
            h("a", { class: `m${i}`, href: month.href }, `${month.name} ${month.code}`),
          ),
        ),
        h(
          "div",
          { class: "dx-wr hd" },
          h("span", {}),
          ...WEEKDAYS_SHORT.map((d) => h("span", {}, d)),
        ),
        ...viz.weeks.map((week) =>
          h(
            "div",
            { class: "dx-wr" },
            h("a", { class: on("wk", week.current), href: week.href }, week.week),
            ...week.days.map((day) =>
              h(
                "a",
                {
                  class: on(`dx-dd m${day.shade}${day.out ? " out" : ""}`, day.current),
                  href: day.href,
                  "aria-label": day.label,
                },
                day.monthStart && h("small", {}, day.monthStart),
                String(day.day),
              ),
            ),
          ),
        ),
      ];

    case "month":
      return [calendar(viz.weeks, true), h("p", { class: "dx-note" }, viz.note)];

    case "week":
      return [
        h(
          "div",
          { class: "dx-wg" },
          ...viz.days.map((day) =>
            h(
              "a",
              { class: on(`dx-wd${day.thursday ? " th" : ""}`, day.current), href: day.href },
              h("span", { class: "n" }, day.name),
              h("b", {}, String(day.day)),
              ...day.dates.map((date) => h("code", {}, date)),
              day.thursday && h("span", { class: "tag" }, day.thursday),
            ),
          ),
        ),
      ];

    case "day":
      return [
        svg(
          "svg",
          { class: "dx-ring", viewBox: "0 0 320 320", role: "group", "aria-label": "Hours of the day" },
          ...viz.hours.map((hour) =>
            svg(
              "a",
              { class: on(hour.night ? "n" : "", hour.current), href: hour.href, "aria-label": hour.label },
              svg("path", { d: hour.path }),
              svg("text", { x: hour.x, y: hour.y }, hour.hour),
            ),
          ),
          svg("text", { class: "c1", x: "160", y: "132" }, viz.weekday),
          svg("text", { class: "c2", x: "160", y: "160" }, viz.date),
          svg("text", { class: "c3", x: "160", y: "188" }, viz.centre),
        ),
        h("p", { class: "dx-note" }, viz.note),
      ];

    case "units":
      return [
        h(
          "div",
          { class: "dx-mg" },
          ...viz.cells.map((unit) =>
            h(
              "a",
              { class: on(unit.shaded ? "a" : "", unit.current), href: unit.href, "aria-label": unit.label },
              unit.unit,
            ),
          ),
        ),
        h("p", { class: "dx-note" }, viz.note),
      ];

    case "second":
      return [
        h("div", { class: "dx-big" }, viz.time, h("span", {}, "5")),
        h("p", { class: "dx-note dx-lead" }, viz.note),
        h("div", { class: "dx-tg" }, ...viz.tenths.map((tenth) => h("div", {}, tenth))),
      ];
  }
}

const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A month: small in the year view (initials, blank days outside it), big on its own. */
function calendar(weeks: CalendarWeek[], big: boolean): HTMLElement {
  const heads = big ? WEEKDAYS_SHORT : ["M", "T", "W", "T", "F", "S", "S"];
  return h(
    "table",
    { class: big ? "dx-cal big" : "dx-cal" },
    h("thead", {}, h("tr", {}, h("th", {}, big ? "Week" : "Wk"), ...heads.map((d) => h("th", {}, d)))),
    h(
      "tbody",
      {},
      ...weeks.map((week) =>
        h(
          "tr",
          {},
          h(
            "td",
            {},
            h(
              "a",
              { class: on("wk", week.current), href: week.href, "aria-label": week.label },
              big ? `W${week.week}` : week.week,
            ),
          ),
          ...week.days.map((day) =>
            day === null
              ? h("td", {})
              : h(
                  "td",
                  {},
                  h(
                    "a",
                    {
                      class: on(big && day.outside ? "x" : "", day.current),
                      href: day.href,
                      "aria-label": day.label,
                    },
                    ...(big
                      ? [
                          h("b", {}, String(day.day)),
                          h("small", {}, day.ordinal),
                          h("small", { class: "ww" }, day.weekDate),
                        ]
                      : [String(day.day)]),
                  ),
                ),
          ),
        ),
      ),
    ),
  );
}

// ---------------------------------------------------------------------------------------
// Building nodes. An attribute that is `null` or `undefined` is left off, as Astro leaves
// it off; a child that is `null`, `undefined`, `false` or `""` is skipped.

type Child = Node | string | null | undefined | false;
type Attrs = Record<string, string | null | undefined>;

function nodes(children: Child[]): (Node | string)[] {
  return children.filter((child): child is Node | string => child !== null && child !== undefined && child !== false && child !== "");
}

function build<E extends Element>(element: E, attrs: Attrs, children: Child[]): E {
  for (const [name, value] of Object.entries(attrs)) {
    if (value !== null && value !== undefined && !(name === "class" && value === "")) {
      element.setAttribute(name, value);
    }
  }
  element.append(...nodes(children));
  return element;
}

function h(tag: string, attrs: Attrs, ...children: Child[]): HTMLElement {
  return build(document.createElement(tag), attrs, children);
}

function svg(tag: string, attrs: Attrs, ...children: Child[]): SVGElement {
  return build(document.createElementNS("http://www.w3.org/2000/svg", tag), attrs, children);
}
