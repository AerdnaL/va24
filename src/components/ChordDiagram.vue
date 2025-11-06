<template>
  <div class="chord-container">
    <!-- Dropdown selector -->
    <div class="controls">
      <label for="entity-select">Select entity:</label>
      <select id="entity-select" v-model="selectedEntity" @change="handleEntityChange">
        <option v-for="ent in entities" :key="ent" :value="ent">{{ ent }}</option>
      </select>
    </div>

    <!-- Chord diagram -->
    <div ref="chart" class="chord-chart"></div>
    <div ref="tooltip" class="tooltip" style="opacity: 0"></div>
  </div>
</template>

<script setup>
import * as d3 from "d3";
import {onMounted, ref, defineEmits} from "vue";

// 🎯 1. DEFINE EMIT EVENT: Declare the custom event this component will send
const emit = defineEmits(['entity-changed']);

const chart = ref(null);
const tooltip = ref(null);
const dataRef = ref(null);

// Initialize with the default entity ID expected by App.vue
const selectedEntity = ref("Mar de la Vida OJSC");

// Entities of interest
const entities = [
  "Mar de la Vida OJSC",
  "979893388",
  "Oceanfront Oasis Inc Carriers",
  "8327",
];

// --- RELATIONSHIP TYPES AND COLOR MAPPING (Consistent with Force Graph) ---
const allLinkTypes = [
  "membership",
  "partnership",
  "ownership",
  "family_relationship",
  "missing",
];

// Map of key to display label
const linkDisplayLabels = {
  "membership": "Membership",
  "partnership": "Partnership",
  "ownership": "Ownership",
  "family_relationship": "Family Relationship",
  "missing": "Unknown / Other",
}

const linkColors = d3
    .scaleOrdinal()
    .domain(allLinkTypes)
    .range(["#1f77b4", "#2ca02c", "#FF8C00", "#9467bd", "#ccc"]);
// --- END OF LINK DEFINITIONS ---


onMounted(async () => {
  try {
    const response = await fetch("/MC1.json");
    if (!response.ok) throw new Error("Failed to load MC1.json");
    const data = await response.json();

    // ✅ Normalize IDs to strings for nodes and links
    data.nodes = data.nodes.map((n) => ({...n, id: String(n.id)}));
    data.links = data.links.map((l) => ({
      source: String(typeof l.source === "object" ? l.source.id : l.source),
      target: String(typeof l.target === "object" ? l.target.id : l.target),
      // 🎯 Ensure link data includes relationship for aggregation
      relationship: l.relationship || l.relation || l.type || "missing",
    }));

    dataRef.value = data;
    renderChord(selectedEntity.value);
  } catch (err) {
    console.error("Error loading dataset:", err);
  }
});

function handleEntityChange() {
  emit('entity-changed', selectedEntity.value);
  d3.select(chart.value).selectAll("*").remove();
  renderChord(selectedEntity.value);
}

function renderChord(entity) {
  const data = dataRef.value;
  if (!data) return;
  entity = String(entity);

  const links = data.links || [];

  // 🎯 DATA AGGREGATION: Count connections by relationship type
  const countsByRelationship = Object.fromEntries(allLinkTypes.map((t) => [t, 0]));
  let connectionCount = 0;

  for (const link of links) {
    if (link.source === entity || link.target === entity) {
      const relationship = link.relationship ?? "missing";

      if (countsByRelationship.hasOwnProperty(relationship)) {
        countsByRelationship[relationship]++;
      } else {
        countsByRelationship["missing"]++;
      }
      connectionCount++;
    }
  }

  // FILTER: Use relationship types that have connections
  const filteredRelationships = allLinkTypes.filter((t) => countsByRelationship[t] > 0);
  const connections = filteredRelationships.map((t) => countsByRelationship[t]);

  if (filteredRelationships.length === 0) return;

  const matrix = [
    [0, ...connections],
    ...filteredRelationships.map((_, i) => {
      const row = Array(filteredRelationships.length + 1).fill(0);
      row[0] = connections[i];
      return row;
    }),
  ];

  // 🎯 NEW: Create an array of raw keys for coloring
  const chordKeys = [entity, ...filteredRelationships];

  // LABELS: Use relationship display names for the arcs (for text display)
  const relationshipLabels = filteredRelationships.map((t) => linkDisplayLabels[t] || t.replace(/_/g, " "));
  const labels = [entity, ...relationshipLabels];

  // COLOR SCALE FIX: Use the consistent link color scale with raw keys as domain
  const colors = d3
      .scaleOrdinal()
      .domain(allLinkTypes)
      .range(linkColors.range());

  // --- VISUALIZATION SETUP (Width, Height, Radius) ---
  const width = 700;
  const height = 500;
  const radius = Math.min(width, height) / 2 - 40;
  const innerRadius = radius * 0.7;
  const outerRadius = radius * 0.85;

  const svg = d3
      .select(chart.value)
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .attr("width", "100%")
      .attr("height", "400px")
      .append("g")
      .attr("transform", `translate(${width / 2}, ${height / 2})`);

  const chord = d3
      .chord()
      .padAngle(0.04)
      .sortSubgroups(d3.descending)
      .sortChords(d3.descending)(matrix);

  const arc = d3.arc().innerRadius(innerRadius).outerRadius(outerRadius);
  const ribbon = d3.ribbon().radius(innerRadius);

  const t = d3.select(tooltip.value);

  // === ARCS (Colored by Relationship Type) ===
  svg
      .append("g")
      .selectAll("path")
      .data(chord.groups)
      .join("path")
      .attr("fill", (d, i) => {
        // 🎯 FIX: Index 0 is the central entity, use a consistent color
        if (i === 0) return "#E74C3C";
        // Use the raw key to get the consistent color
        return colors(chordKeys[i]);
      })
      .attr("stroke", (d, i) => {
        if (i === 0) return d3.rgb("#E74C3C").darker();
        return d3.rgb(colors(chordKeys[i])).darker();
      })
      .attr("d", arc)
      .on("mouseover", function (event, d) {
        const [x, y] = d3.pointer(event, chart.value);
        d3.select(this).attr("stroke-width", 2);
        t.transition().duration(200).style("opacity", 0.95);
        t.html(`<strong>${labels[d.index]}</strong><br/>Connections: ${d.value}`)
            .style("left", `${x + 12}px`)
            .style("top", `${y - 12}px`);
      })
      .on("mouseout", function () {
        d3.select(this).attr("stroke-width", 1);
        t.transition().duration(200).style("opacity", 0);
      });

// === LABELS (Relationship Labels) ===
  svg
      .append("g")
      .selectAll("text")
      .data(chord.groups)
      .join("text")
      .each((d) => (d.angle = (d.startAngle + d.endAngle) / 2))
      .attr("dy", ".35em")
      .attr("transform", (d) => {
        const rotate = (d.angle * 180) / Math.PI - 90;
        const flip = d.angle > Math.PI ? "rotate(180)" : "";
        const dist = outerRadius + 20;
        return `rotate(${rotate}) translate(${dist}) ${flip}`;
      })
      .attr("text-anchor", (d) => (d.angle > Math.PI ? "end" : "start"))
      .text((d) => labels[d.index])
      .style("font-size", "16px")
      .style("fill", "#222")
      .style("cursor", "default")
      .on("mouseover", function (event, d) {
        const [x, y] = d3.pointer(event, chart.value);
        d3.select(this).style("font-weight", "700");
        t.transition().duration(200).style("opacity", 0.95);
        t.html(`<strong>${labels[d.index]}</strong><br/>Connections: ${d.value}`)
            .style("left", `${x + 12}px`)
            .style("top", `${y - 12}px`);
      })
      .on("mouseout", function () {
        d3.select(this).style("font-weight", null);
        t.transition().duration(200).style("opacity", 0);
      });

// === RIBBONS (Colored by Relationship Type) ===
  svg
      .append("g")
      .attr("fill-opacity", 0.75)
      .selectAll("path")
      .data(chord)
      .join("path")
      .attr("d", ribbon)
      .attr("fill", (d) => {
        // 🎯 FIX: Use the raw key (chordKeys) for ribbon coloring
        return colors(chordKeys[d.target.index]);
      })
      .attr("stroke", (d) => d3.rgb(colors(chordKeys[d.target.index])).darker())
      .on("mouseover", function (event, d) {
        const [x, y] = d3.pointer(event, chart.value);
        d3.select(this).attr("fill-opacity", 1);
        t.transition().duration(200).style("opacity", 0.95);
        t.html(
            `<strong>${labels[d.source.index]}</strong> → <strong>${labels[d.target.index]}</strong><br/>Value: ${d.source.value}`
        )
            .style("left", `${x + 12}px`)
            .style("top", `${y - 12}px`);
      })
      .on("mouseout", function () {
        d3.select(this).attr("fill-opacity", 0.75);
        t.transition().duration(200).style("opacity", 0);
      });


}
</script>

<style scoped>
.chord-container {
  position: relative;
  width: 100%;
  max-width: 750px;
  margin: 0 auto;
}

.controls {
  position: relative;
  z-index: 10;
  margin-bottom: 1rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-family: sans-serif;
}

select {
  padding: 5px 8px;
  border-radius: 4px;
  border: 1px solid #ccc;
  font-size: 14px;
}

.chord-chart {
  position: relative;
  z-index: 1;
  width: 100%;
  max-height: 600px;
  overflow: visible;
}

/* Tooltip style */
.tooltip {
  position: absolute;
  background: rgba(0, 0, 0, 0.75);
  color: #fff;
  padding: 6px 10px;
  border-radius: 4px;
  pointer-events: none;
  font-size: 13px;
  line-height: 1.3;
}
</style>
