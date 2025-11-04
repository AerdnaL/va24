<template>
  <div class="force-layout">
    <!-- === Left Sidebar === -->
    <div class="controls">
      <h3>Suspected Entities</h3>
      <div v-for="entity in suspectEntities" :key="entity" class="checkbox-item">
        <input
            type="checkbox"
            :id="entity"
            v-model="activeSuspects"
            :value="entity"
        />
        <label :for="entity">{{ entity }}</label>
      </div>

      <h3 style="margin-top: 1rem;">Connection Types</h3>
      <div
          v-for="type in linkTypes"
          :key="type.key"
          class="checkbox-item"
          :style="{ color: linkColors(type.key) }"
      >
        <input
            type="checkbox"
            :id="type.key"
            v-model="activeLinkTypes"
            :value="type.key"
        />
        <label :for="type.key">
          <span
              class="color-box"
              :style="{ backgroundColor: linkColors(type.key) }"
          ></span>
          {{ type.label }}
        </label>
      </div>
    </div>

    <!-- === Graph Area === -->
    <div class="graph-container">
      <svg ref="svg"></svg>
      <div ref="tooltip" class="tooltip" style="opacity: 0"></div>
    </div>
  </div>
</template>

<script setup>
import * as d3 from "d3";
import { ref, onMounted, watch, onBeforeUnmount } from "vue";

const svg = ref(null);
const tooltip = ref(null);
const dataRef = ref(null);
const simulationRef = ref(null);

// suspects
const suspectEntities = [
  "Mar de la Vida OJSC",
  "979893388",
  "Oceanfront Oasis Inc Carriers",
  "8327",
];

// which suspects and link types are active
const activeSuspects = ref([...suspectEntities]);
const linkTypes = [
  { key: "membership", label: "Membership" },
  { key: "partnership", label: "Partnership" },
  { key: "ownership", label: "Ownership" },
  { key: "family_relationship", label: "Family Relationship" },
  { key: "missing", label: "Unknown / Other" },
];
const activeLinkTypes = ref(linkTypes.map((t) => t.key)); // start with all checked

// color scales
const nodeColor = d3
    .scaleOrdinal()
    .domain([
      "person",
      "organization",
      "company",
      "political_organization",
      "location",
      "vessel",
      "event",
      "movement",
      "unknown",
    ])
    .range([
      "#3498DB",
      "#9B59B6",
      "#1ABC9C",
      "#E67E22",
      "#2ECC71",
      "#F1C40F",
      "#E74C3C",
      "#8E44AD",
      "#95A5A6",
    ]);

const linkColors = d3
    .scaleOrdinal()
    .domain(["membership", "partnership", "ownership", "family_relationship", "missing"])
    .range(["#1f77b4", "#2ca02c", "#d62728", "#9467bd", "#ccc"]);

onMounted(async () => {
  const resp = await fetch("/MC1.json");
  const data = await resp.json();

  data.nodes = data.nodes.map((n) => ({ ...n, id: String(n.id) }));
  data.links = data.links.map((l) => ({
    source: String(typeof l.source === "object" ? l.source.id : l.source),
    target: String(typeof l.target === "object" ? l.target.id : l.target),
    relationship: l.relationship || l.relation || l.type || "missing",
  }));

  dataRef.value = data;
  updateGraph();
});

watch([activeSuspects, activeLinkTypes], updateGraph, { deep: true });

onBeforeUnmount(() => {
  if (simulationRef.value) simulationRef.value.stop();
});

// === Rebuild the graph whenever selections change ===
function updateGraph() {
  if (simulationRef.value) simulationRef.value.stop();
  d3.select(svg.value).selectAll("*").remove();

  if (!activeSuspects.value.length || !activeLinkTypes.value.length) {
    const svgEl = d3
        .select(svg.value)
        .attr("viewBox", `0 0 900 600`)
        .attr("width", "100%")
        .attr("height", 600);

    svgEl
        .append("text")
        .attr("x", 20)
        .attr("y", 30)
        .attr("fill", "#666")
        .text("No filters selected — please check at least one suspect and link type.");
    return;
  }

  renderGraph();
}

function renderGraph() {
  const data = dataRef.value;
  const suspects = new Set(activeSuspects.value.map(String));
  const allowedTypes = new Set(activeLinkTypes.value);

  const neighborSet = new Set();

  // Filter links by both suspect and relationship type
  const filteredLinks = data.links.filter((l) => {
    if (
        allowedTypes.has(l.relationship) &&
        (suspects.has(l.source) || suspects.has(l.target))
    ) {
      neighborSet.add(l.source);
      neighborSet.add(l.target);
      return true;
    }
    return false;
  });

  const filteredNodes = data.nodes.filter((n) => neighborSet.has(n.id));

  const nodeById = new Map(filteredNodes.map((n) => [n.id, n]));
  const linksForSim = filteredLinks.map((l) => ({
    source: nodeById.get(l.source) || l.source,
    target: nodeById.get(l.target) || l.target,
    relationship: l.relationship || "missing",
  }));

  const width = 900;
  const height = 600;
  const svgEl = d3
      .select(svg.value)
      .attr("viewBox", [0, 0, width, height])
      .attr("width", "100%")
      .attr("height", height);
  const t = d3.select(tooltip.value);

  // Arrows
  const defs = svgEl.append("defs");
  defs
      .selectAll("marker")
      .data(["membership", "partnership", "ownership", "family_relationship", "missing"])
      .join("marker")
      .attr("id", (d) => `arrow-${d}`)
      .attr("viewBox", "0 -5 10 10")
      .attr("refX", 15)
      .attr("refY", 0)
      .attr("markerWidth", 6)
      .attr("markerHeight", 6)
      .attr("orient", "auto")
      .append("path")
      .attr("fill", (d) => linkColors(d))
      .attr("d", "M0,-5L10,0L0,5");

  const simulation = d3
      .forceSimulation(filteredNodes)
      .force("link", d3.forceLink(linksForSim).id((d) => d.id).distance(90))
      .force("charge", d3.forceManyBody().strength(-130))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collision", d3.forceCollide().radius(25));

  simulationRef.value = simulation;

  // Links
  const link = svgEl
      .append("g")
      .attr("stroke-opacity", 0.9)
      .selectAll("line")
      .data(linksForSim)
      .join("line")
      .attr("stroke", (d) => linkColors(d.relationship))
      .attr("stroke-width", 2)
      .attr("marker-end", (d) => `url(#arrow-${d.relationship})`);

  // Nodes
  const node = svgEl
      .append("g")
      .selectAll("circle")
      .data(filteredNodes)
      .join("circle")
      .attr("r", (d) => (suspects.has(d.id) ? 10 : 6))
      .attr("fill", (d) => nodeColor(d.type || "unknown"))
      .attr("stroke", (d) => (suspects.has(d.id) ? "#E74C3C" : "#333"))
      .attr("stroke-width", (d) => (suspects.has(d.id) ? 2.5 : 1))
      .call(drag(simulation));

  // Tooltips
  node
      .on("mouseover", function (event, d) {
        d3.select(this).attr("stroke-width", 3);
        const [x, y] = d3.pointer(event, svg.value);
        t.transition().duration(100).style("opacity", 0.95);
        t.html(
            `<strong>${d.id}</strong><br/>Type: ${d.type || "unknown"}<br/>Country: ${
                d.country || "N/A"
            }`
        )
            .style("left", `${x + 12}px`)
            .style("top", `${y - 12}px`);
      })
      .on("mouseout", function () {
        d3.select(this).attr("stroke-width", (d) => (suspects.has(d.id) ? 2.5 : 1));
        t.transition().duration(100).style("opacity", 0);
      });

  link
      .on("mouseover", function (event, d) {
        d3.select(this).attr("stroke-width", 3);
        const [x, y] = d3.pointer(event, svg.value);
        t.transition().duration(100).style("opacity", 0.95);
        t.html(
            `<strong>Connection</strong><br/>Source: ${
                d.source.id || d.source
            }<br/>Target: ${d.target.id || d.target}<br/>Type: ${d.relationship}`
        )
            .style("left", `${x + 12}px`)
            .style("top", `${y - 12}px`);
      })
      .on("mouseout", function () {
        d3.select(this).attr("stroke-width", 2);
        t.transition().duration(100).style("opacity", 0);
      });

  const labels = svgEl
      .append("g")
      .selectAll("text")
      .data(filteredNodes.filter((n) => suspects.has(n.id)))
      .join("text")
      .text((d) => d.id)
      .attr("font-size", 12)
      .attr("fill", "#111")
      .attr("dy", -12);

  const zoom = d3.zoom().scaleExtent([0.3, 4]).on("zoom", (event) => {
    svgEl.selectAll("g").attr("transform", event.transform);
  });
  svgEl.call(zoom);

  simulation.on("tick", () => {
    link
        .attr("x1", (d) => d.source.x)
        .attr("y1", (d) => d.source.y)
        .attr("x2", (d) => d.target.x)
        .attr("y2", (d) => d.target.y);
    node.attr("cx", (d) => d.x).attr("cy", (d) => d.y);
    labels.attr("x", (d) => d.x).attr("y", (d) => d.y);
  });
}

// Drag helpers
function drag(sim) {
  function started(event) {
    if (!event.active) sim.alphaTarget(0.3).restart();
    event.subject.fx = event.subject.x;
    event.subject.fy = event.subject.y;
  }
  function dragged(event) {
    event.subject.fx = event.x;
    event.subject.fy = event.y;
  }
  function ended(event) {
    if (!event.active) sim.alphaTarget(0);
    event.subject.fx = null;
    event.subject.fy = null;
  }
  return d3.drag().on("start", started).on("drag", dragged).on("end", ended);
}
</script>

<style scoped>
.force-layout {
  display: flex;
  align-items: stretch;
  width: 100%;
}

.controls {
  width: 270px;
  background: #f7f7f7;
  border-right: 1px solid #ddd;
  padding: 1rem;
  font-family: system-ui, sans-serif;
}

.controls h3 {
  margin: 0.5rem 0;
  font-size: 1rem;
  color: #333;
  border-bottom: 1px solid #ddd;
  padding-bottom: 0.2rem;
}

.checkbox-item {
  margin: 0.45rem 0;
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.9rem;
}

.color-box {
  width: 12px;
  height: 12px;
  display: inline-block;
  border-radius: 2px;
  margin-right: 6px;
}

.graph-container {
  flex: 1;
  position: relative;
}

svg {
  background: #fafafa;
  border: 1px solid #ddd;
}

.tooltip {
  position: absolute;
  background: rgba(0, 0, 0, 0.85);
  color: #fff;
  padding: 6px 10px;
  border-radius: 4px;
  pointer-events: none;
  font-size: 13px;
  line-height: 1.3;
  transition: opacity 0.15s ease;
}
</style>
