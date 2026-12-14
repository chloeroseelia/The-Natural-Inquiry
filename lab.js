// The Lab: experiment 01 (cell-counting viewer) and experiment 02 (site genome).
(() => {
  const SVG_NS = "http://www.w3.org/2000/svg";

  /* ---------- Experiment 01: can a computer count cells? ---------- */

  /* Some brown outlines run off the edge of the image and come back in
     somewhere else. Left as they are, SVG closes them with a straight line
     across the tissue. Close them along the image border instead, picking
     the way round that matches the brown area the data reports. */
  function closeOutlineAtEdges(path, size, targetPercent) {
    const edge = 3;
    const rings = path.split(/Z/i).filter((part) => part.trim()).map((part) => {
      const numbers = part.match(/-?\d+(?:\.\d+)?/g).map(Number);
      const points = [];
      for (let i = 0; i + 1 < numbers.length; i += 2) points.push([numbers[i], numbers[i + 1]]);
      return points;
    });
    const onEdge = ([x, y]) => x <= edge || y <= edge || x >= size - edge || y >= size - edge;
    // Position along the border, going clockwise from the top-left corner.
    const perimeter = 4 * size;
    const along = ([x, y]) => {
      if (y <= edge) return x;
      if (x >= size - edge) return size + y;
      if (y >= size - edge) return 3 * size - x;
      return 4 * size - y;
    };
    const corners = [[0, 0], [size, 0], [size, size], [0, size]].map((point, i) => ({ point, at: i * size }));
    const cornersBetween = (from, to, direction) => {
      const start = along(from);
      const distance = (at) => (direction * (at - start) + 2 * perimeter) % perimeter;
      const total = distance(along(to));
      return corners
        .filter(({ at }) => distance(at) > 0 && distance(at) < total)
        .sort((a, b) => distance(a.at) - distance(b.at))
        .map(({ point }) => point);
    };
    const signedArea = (points) => points.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = points[(i + 1) % points.length];
      return sum + x * nextY - nextX * y;
    }, 0) / 2;

    const open = rings.map((points, index) => ({ points, index })).filter(({ points }) => {
      const first = points[0];
      const last = points[points.length - 1];
      return points.length > 2 && onEdge(first) && onEdge(last)
        && Math.hypot(last[0] - first[0], last[1] - first[1]) > edge * 2;
    });
    if (!open.length || open.length > 8 || typeof targetPercent !== "number") return path;

    const closedArea = rings
      .filter((_, index) => !open.some((ring) => ring.index === index))
      .reduce((sum, points) => sum + signedArea(points), 0);
    const closeRing = (points, direction) =>
      points.concat(cornersBetween(points[points.length - 1], points[0], direction));

    // Try each way round for each open outline; keep the closest match.
    let best = null;
    for (let mask = 0; mask < 2 ** open.length; mask += 1) {
      const closed = open.map(({ points }, i) => closeRing(points, mask & (1 << i) ? -1 : 1));
      const area = closedArea + closed.reduce((sum, points) => sum + signedArea(points), 0);
      const miss = Math.abs((100 * area) / (size * size) - targetPercent);
      if (!best || miss < best.miss) best = { miss, closed };
    }
    best.closed.forEach((points, i) => { rings[open[i].index] = points; });
    return rings
      .map((points) => `M${points.map(([x, y]) => `${x} ${y}`).join("L")}Z`)
      .join("");
  }

  function setUpCellViewer() {
    const data = window.naturalInquiryLabNuclei;
    const stage = document.querySelector("#cell-stage");
    if (!data || !stage) return;

    const layers = {
      negative: document.querySelector("#layer-negative"),
      positive: document.querySelector("#layer-positive"),
      dab: document.querySelector("#layer-dab"),
    };

    const drawCircles = (group, nuclei) => {
      const fragment = document.createDocumentFragment();
      for (const [x, y, r] of nuclei) {
        const circle = document.createElementNS(SVG_NS, "circle");
        circle.setAttribute("cx", x);
        circle.setAttribute("cy", y);
        circle.setAttribute("r", r);
        fragment.append(circle);
      }
      group.replaceChildren(fragment);
    };

    drawCircles(layers.negative, data.dabNegative);
    drawCircles(layers.positive, data.dabPositive);
    layers.dab.setAttribute("d", closeOutlineAtEdges(data.dabOutlinePath, data.imageSize || 512, data.dabAreaPercent));

    // Counts and the summary line come from the data file.
    const negative = data.dabNegative.length;
    const positive = data.dabPositive.length;
    const total = negative + positive;
    const counts = {
      negative: String(negative),
      positive: String(positive),
      dab: `${data.dabAreaPercent}%`,
    };
    document.querySelectorAll("[data-count]").forEach((element) => {
      element.textContent = counts[element.dataset.count];
    });
    const totalLine = document.querySelector("#cell-total");
    if (totalLine) {
      const percentInBrown = Math.round((positive / total) * 100);
      totalLine.textContent = `Python’s count: ${total} nuclei · ${percentInBrown}% in the brown`;
    }

    // Layer toggles.
    document.querySelectorAll(".layer-toggle").forEach((button) => {
      const layer = layers[button.dataset.layer];
      const sync = () => {
        const on = button.getAttribute("aria-pressed") === "true";
        layer.toggleAttribute("hidden", !on);
        const count = button.querySelector(".layer-count");
        if (count) count.dataset.state = on ? "on" : "off";
      };
      sync();
      button.addEventListener("click", () => {
        const on = button.getAttribute("aria-pressed") === "true";
        button.setAttribute("aria-pressed", String(!on));
        sync();
      });
    });

    // Zoom: 1x, 2x, 3x, centered.
    const zoomIn = document.querySelector("#zoom-in");
    const zoomOut = document.querySelector("#zoom-out");
    const zoomChip = document.querySelector("#zoom-chip");
    const size = data.imageSize || 512;
    let zoom = 1;

    const applyZoom = () => {
      stage.style.transform = `scale(${zoom})`;
      zoomChip.textContent = `${zoom}× · ${Math.round(size / zoom)} px field`;
      zoomOut.disabled = zoom === 1;
      zoomIn.disabled = zoom === 3;
    };
    zoomIn.addEventListener("click", () => {
      zoom = Math.min(3, zoom + 1);
      applyZoom();
    });
    zoomOut.addEventListener("click", () => {
      zoom = Math.max(1, zoom - 1);
      applyZoom();
    });
    applyZoom();
  }

  /* ---------- Experiment 02: what if my website had DNA? ---------- */

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const parseDay = (isoDate) => {
    const [year, month, day] = isoDate.split("-").map(Number);
    return { year, month, day };
  };

  const formatDay = (isoDate, withYear) => {
    const { year, month, day } = parseDay(isoDate);
    return `${MONTHS[month - 1]} ${day}${withYear ? `, ${year}` : ""}`;
  };

  const formatRange = (first, last) => {
    const sameYear = parseDay(first).year === parseDay(last).year;
    return `${formatDay(first, !sameYear)} – ${formatDay(last, true)}`;
  };

  const shadeLevel = (count) => {
    if (count <= 0) return 0;
    if (count === 1) return 1;
    if (count === 2) return 2;
    if (count <= 4) return 3;
    return 4;
  };

  function setUpGenome() {
    const genome = window.naturalInquirySiteGenome;
    const section = document.querySelector("#experiment-genome");
    if (!section) return;
    if (!genome || !genome.length || !genome.grid || !Array.isArray(genome.grid.counts)) {
      section.hidden = true;
      return;
    }

    const range = genome.firstCommit && genome.lastCommit ? formatRange(genome.firstCommit, genome.lastCommit) : "";

    // Commit grid: 7 rows (Sunday first), one column per week, oldest on the left.
    const counts = genome.grid.counts;
    const weeks = Math.ceil(counts.length / 7);
    const yearCommits = counts.reduce((sum, value) => sum + value, 0);
    const grid = document.querySelector("#commit-grid");
    const fragment = document.createDocumentFragment();
    counts.forEach((count, index) => {
      const cell = document.createElement("span");
      cell.className = `commit-cell level-${shadeLevel(count)}`;
      if (Math.floor(index / 7) < weeks - 26) cell.classList.add("is-older");
      fragment.append(cell);
    });
    grid.replaceChildren(fragment);
    grid.setAttribute(
      "aria-label",
      range
        ? `${genome.commits} commits between ${formatRange(genome.firstCommit, genome.lastCommit).replace(" – ", " and ")}`
        : `${yearCommits} commits in the last 12 months`
    );
    document.querySelector("#grid-meta").textContent =
      `The-Natural-Inquiry · last 12 months · ${yearCommits} ${yearCommits === 1 ? "commit" : "commits"}`;

    // Genome stats and the first 160 bases, grouped by 10.
    document.querySelector("#genome-meta").textContent =
      `from ${genome.commits} ${genome.commits === 1 ? "commit" : "commits"}${range ? ` · ${range}` : ""}`;
    document.querySelector("#genome-length").textContent = genome.length.toLocaleString("en-US");
    document.querySelector("#genome-gc").textContent = `${genome.gc}%`;
    document.querySelector("#genome-recent").textContent = `+${(genome.basesLast30Days || 0).toLocaleString("en-US")}`;
    const bases = genome.sequence.slice(0, 160).match(/.{1,10}/g) || [];
    document.querySelector("#genome-sequence").textContent =
      bases.join(" ") + (genome.sequence.length > 160 ? "…" : "");

    section.hidden = false;
  }

  function init() {
    setUpCellViewer();
    setUpGenome();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
