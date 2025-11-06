<template>
  <div class="force-layout">
    <!-- === Left Sidebar === -->
    <div class="controls">
      <h3>Suspected Entities</h3>
      <div
          v-for="entity in suspectEntities"
          :key="entity"
          class="checkbox-item"
      >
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

      <h3 style="margin-top: 1rem;">Node Types</h3>
      <div
          v-for="type in nodeTypes"
          :key="type.key"
          class="checkbox-item"
      >
        <input
            type="checkbox"
            :id="'node-' + type.key"
            v-model="activeNodeTypes"
            :value="type.key"
        />
        <label :for="'node-' + type.key">
          <span
              class="icon-box-legend"
          >
            <img :src="nodeImageSources[type.key]" :alt="type.label + ' icon'" class="legend-icon" />
          </span>
          {{ type.label }}
        </label>
      </div>

      <!-- ✅ Simplified Neighborhood Depth Slider -->
      <h3 style="margin-top: 1rem;">Neighborhood Depth</h3>
      <div class="slider-control">
        <input
            type="range"
            min="1"
            max="2"
            step="1"
            v-model.number="depthLevel"
        />
        <div class="slider-labels">
          <span>1</span>
          <span>2</span>
        </div>
        <p class="depth-value">Current depth: {{ depthLevel }}</p>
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
import { ref, onMounted, watch, onBeforeUnmount, defineProps } from "vue";

// 🎯 1. ACCEPT PROP FROM PARENT
const props = defineProps({
  primaryEntityId: {
    type: String,
    default: null,
  },
});

const svg = ref(null);
const tooltip = ref(null);
const dataRef = ref(null);
const simulationRef = ref(null);

const suspectEntities = [
  "Mar de la Vida OJSC",
  "979893388",
  "Oceanfront Oasis Inc Carriers",
  "8327",
];

const ICON_SIZE_DEFAULT = 24;
const ICON_SIZE_SUSPECT = 36;

// 🎯 INITIAL STATE: Set by prop value on load
const activeSuspects = ref([]);
// 🎯 INITIAL STATE: Set to 2 for deep neighborhood on initial load
const depthLevel = ref(2);

const linkTypes = [
  { key: "membership", label: "Membership" },
  { key: "partnership", label: "Partnership" },
  { key: "ownership", label: "Ownership" },
  { key: "family_relationship", label: "Family Relationship" },
  { key: "missing", label: "Unknown / Other" },
];
const activeLinkTypes = ref(linkTypes.map((t) => t.key));

const nodeTypes = [
  { key: "person", label: "Person" },
  { key: "organization", label: "Organization" },
  { key: "company", label: "Company" },
  { key: "political_organization", label: "Political Organization" },
  { key: "location", label: "Location" },
  { key: "vessel", label: "Vessel" },
  { key: "event", label: "Event" },
  { key: "movement", label: "Movement" },
  { key: "unknown", label: "Unknown" },
];

const activeNodeTypes = ref(nodeTypes.map((t) => t.key));

const nodeImageSources = {
  "person": "/icons/person.svg",
  "organization": "/icons/organization.svg",
  "company": "/icons/company.svg",
  "political_organization": "/icons/political_organization.svg",
  "location": "/icons/location.svg",
  "vessel": "/icons/vessel.svg",
  "event": "/icons/event.svg",
  "movement": "/icons/movement.svg",
  "unknown": "/icons/unknown.svg",
};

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
    .domain([
      "membership",
      "partnership",
      "ownership",
      "family_relationship",
      "missing",
    ])
    .range(["#1f77b4", "#2ca02c", "#d62728", "#9467bd", "#ccc"]);

// --- Function Definitions ---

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

function getNeighborhood(data, suspectsSet, allowedTypes, depth = 1) {
  const links = (data.links || []).map(l => ({
    source: String(l.source?.id ?? l.source),
    target: String(l.target?.id ?? l.target),
    relationship: l.relationship ?? l.relation ?? l.type ?? "missing",
  }));

  const suspects = new Set([...suspectsSet].map(String));

  // LEVEL 1: nodes directly connected to suspects
  const level1 = new Set();
  for (const l of links) {
    if (!allowedTypes.has(l.relationship)) continue;
    if (suspects.has(l.source) && !suspects.has(l.target)) level1.add(l.target);
    else if (suspects.has(l.target) && !suspects.has(l.source)) level1.add(l.source);
  }

  const getFilteredData = (ids) => {
    const nodeIds = new Set(ids);

    const filteredLinks = links.filter(l => {
      if (!allowedTypes.has(l.relationship)) return false;
      if (!nodeIds.has(l.source) || !nodeIds.has(l.target)) return false;

      const isSuspect = suspects.has(l.source) || suspects.has(l.target);
      const isLevel1Connection = level1.has(l.source) && level1.has(l.target);

      if (depth === 1) return isSuspect;

      const isLevel1Level2 = (level1.has(l.source) && level2.has(l.target)) || (level1.has(l.target) && level2.has(l.source));

      return isSuspect || isLevel1Level2 || isLevel1Connection;
    });

    const filteredNodes = (data.nodes || []).filter(n => nodeIds.has(String(n.id)));
    return { filteredNodes, filteredLinks };
  }

  if (depth === 1) {
    return getFilteredData([...suspects, ...level1]);
  }

  // LEVEL 2: nodes directly connected to level1 nodes
  const level2 = new Set();
  for (const l of links) {
    if (!allowedTypes.has(l.relationship)) continue;
    if (level1.has(l.source) && !suspects.has(l.target) && !level1.has(l.target)) {
      level2.add(l.target);
    } else if (level1.has(l.target) && !suspects.has(l.source) && !level1.has(l.source)) {
      level2.add(l.source);
    }
  }

  return getFilteredData([...suspects, ...level1, ...level2]);
}

function renderGraph(filteredNodes, filteredLinks, suspects) {
  const width = 900;
  const height = 600;
  const nodeById = new Map(filteredNodes.map((n) => [n.id, n]));

  const linksForSim = filteredLinks.map((l) => ({
    source: nodeById.get(l.source) || l.source,
    target: nodeById.get(l.target) || l.target,
    relationship: l.relationship || "missing",
  }));

  const svgEl = d3
      .select(svg.value)
      .attr("viewBox", [0, 0, width, height])
      .attr("width", "100%")
      .attr("height", "100%"); // FIX: Height 100%

  const t = d3.select(tooltip.value);

  const mainGroup = svgEl.append("g").attr("class", "main-group");

  const defs = svgEl.append("defs");
  // Markers code removed for brevity

  const simulation = d3
      .forceSimulation(filteredNodes)
      .force("link", d3.forceLink(linksForSim).id((d) => d.id).distance(90))
      .force("charge", d3.forceManyBody().strength(-130))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collision", d3.forceCollide().radius(25));

  simulationRef.value = simulation;

  // Links attached to mainGroup
  const link = mainGroup
      .append("g")
      .attr("stroke-opacity", 0.9)
      .selectAll("line")
      .data(linksForSim)
      .join("line")
      .attr("stroke", (d) => linkColors(d.relationship))
      .attr("stroke-width", 1);

  // Node Groups for Images and Text Labels
  const nodeGroup = mainGroup
      .append("g")
      .attr("class", "nodes")
      .selectAll("g")
      .data(filteredNodes)
      .join("g")
      .call(drag(simulation));

  // Draw the <image> element for custom SVG icons
  const nodeImages = nodeGroup.append("image")
      .attr("href", (d) => {
        const rawPath = nodeImageSources[d.type] || nodeImageSources['unknown'];
        return rawPath ? rawPath.replace('public', '') : '/icons/unknown.svg';
      })
      .attr("width", (d) => suspects.has(d.id) ? ICON_SIZE_SUSPECT : ICON_SIZE_DEFAULT)
      .attr("height", (d) => suspects.has(d.id) ? ICON_SIZE_SUSPECT : ICON_SIZE_DEFAULT)
      .attr("x", (d) => -(suspects.has(d.id) ? ICON_SIZE_SUSPECT / 2 : ICON_SIZE_DEFAULT / 2))
      .attr("y", (d) => -(suspects.has(d.id) ? ICON_SIZE_SUSPECT / 2 : ICON_SIZE_DEFAULT / 2));

  // Optional: Add a subtle circular stroke around suspects for emphasis
  if (nodeGroup.size() > 0) {
    nodeGroup.select(function(d) { return suspects.has(d.id) ? this : null; })
        .insert("circle", "image")
        .attr("r", 14)
        .attr("fill", "transparent")
        .attr("stroke", "#E74C3C")
        .attr("stroke-width", 2.5);
  }

  // Add the text label
  nodeGroup.append("text")
      .attr("text-anchor", "middle")
      .attr("y", (d) => (suspects.has(d.id) ? 22 : 16))
      .attr("font-size", (d) => (suspects.has(d.id) ? 11 : 9))
      .attr("fill", "#333")
      .style("pointer-events", "none")
      .text((d) => d.name || d.id);

  // Apply mouse/tooltip handlers to the nodeImages selection
  nodeImages
      .on("mouseover", (event, d) => {
        t.transition().duration(200).style("opacity", 0.9);
        t.html(`
            <strong>Name:</strong> ${d.name || d.id}<br>
            <strong>Type:</strong> ${d.type || 'unknown'}<br>
            <strong>Country:</strong> ${d.country || 'N/A'}<br>
            ${d.type === 'vessel' ? `<strong>IMO:</strong> ${d.IMO || 'N/A'}` : ''}
          `)
            .style("left", (event.clientX + 5) + "px")
            .style("top", (event.clientY - 5) + "px");
      })
      .on("mousemove", (event, d) => {
        t.style("left", (event.clientX + 5) + "px")
            .style("top", (event.clientY - 5) + "px");
      })
      .on("mouseout", (d) => {
        t.transition().duration(500).style("opacity", 0);
      });

  const zoom = d3.zoom().scaleExtent([0.3, 4]).on("zoom", (event) => {
    mainGroup.attr("transform", event.transform);
  });
  svgEl.call(zoom);

  simulation.on("tick", () => {
    link
        .attr("x1", (d) => d.source.x)
        .attr("y1", (d) => d.source.y)
        .attr("x2", (d) => d.target.x)
        .attr("y2", (d) => d.target.y);

    nodeGroup.attr("transform", d => `translate(${d.x}, ${d.y})`);
  });
}

function updateGraph() {
  simulationRef.value?.stop();
  d3.select(svg.value).selectAll("*").remove();

  const data = dataRef.value;
  if (!data) return;

  const suspects = new Set(activeSuspects.value.map(String));
  const allowedTypes = new Set(activeLinkTypes.value);
  const depth = depthLevel.value;

  let { filteredNodes, filteredLinks } = getNeighborhood(data, suspects, allowedTypes, depth);

  const allowedNodeTypes = new Set(activeNodeTypes.value);

  const finalNodes = filteredNodes.filter(n => {
    return suspects.has(n.id) || allowedNodeTypes.has(n.type || 'unknown');
  });

  const finalNodeIds = new Set(finalNodes.map(n => n.id));

  const finalLinks = filteredLinks.filter(l =>
      finalNodeIds.has(String(l.source?.id ?? l.source)) &&
      finalNodeIds.has(String(l.target?.id ?? l.target))
  );

  filteredNodes = finalNodes;
  filteredLinks = finalLinks;

  if (filteredNodes.length === 0) {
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
        .text("No nodes to display for current filters.");
    return;
  }

  renderGraph(filteredNodes, filteredLinks, suspects);
}

// 🎯 INITIALIZATION LOGIC: Handles initial load and prop changes
function initializeGraphState(id) {
  // 1. Set the initial state based on the selected entity
  if (id) {
    activeSuspects.value = [id];
    depthLevel.value = 2; // Always show level 2 connections when controlled by chord
  }
  // 2. Only run updateGraph if data is ready
  if (dataRef.value) {
    updateGraph();
  }
}

// 🎯 WATCHER: Monitor the prop from the parent
watch(() => props.primaryEntityId, (newId) => {
  // If the ID is the same, do nothing (prevents unnecessary redraws)
  if (newId && activeSuspects.value[0] === newId) return;

  // Trigger the state update and redraw
  initializeGraphState(newId);
}, { immediate: true }); // immediate: true ensures it runs once on component creation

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

  // Call initialize logic with the prop's initial value
  initializeGraphState(props.primaryEntityId);
});

watch([activeSuspects, activeLinkTypes, depthLevel, activeNodeTypes], updateGraph, { deep: true });
onBeforeUnmount(() => simulationRef.value?.stop());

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

/* FIX: Redefining color-box to work with the image legend */
.color-box {
  width: 12px;
  height: 12px;
  display: inline-block;
  border-radius: 2px;
  margin-right: 6px;
  /* background-color: transparent !important; */ /* No need to overwrite */
}

/* NEW: Styling for Icon Legend */
.icon-box-legend {
  width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-right: 6px;
}

.legend-icon {
  width: 14px;
  height: 14px;
}

.slider-control {
  margin-top: 0.5rem;
  margin-bottom: 1rem;
}

.slider-control input[type="range"] {
  width: 100%;
  accent-color: #3498db;
}

.slider-labels {
  display: flex;
  justify-content: space-between;
  font-size: 0.8rem;
  color: #666;
}

.depth-value {
  text-align: center;
  font-size: 0.85rem;
  color: #333;
  margin-top: 0.3rem;
}

.graph-container {
  flex: 1;
  position: relative;
  min-height: 100%; /* FIX: Ensure graph container stretches */
}

.tooltip {
  position: fixed;
  text-align: left;
  padding: 8px;
  font: 12px sans-serif;
  background: #333;
  color: white;
  border: 0px;
  border-radius: 4px;
  pointer-events: none;
  z-index: 1000;
}

svg {
  background: #fafafa;
  border: 1px solid #ddd;
  width: 100%;
  height: 100%; /* FIX: SVG must take 100% of parent height */
}
</style>
