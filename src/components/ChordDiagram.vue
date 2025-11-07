<template>
  <div class="chord-container">
    <div class="controls">
      <label for="entity-select">Select entity:</label>
      <select id="entity-select" v-model="selectedEntity" @change="handleEntityChange">
        <option v-for="ent in entities" :key="ent" :value="ent">{{ ent }}</option>
      </select>
    </div>
    <div ref="chart" class="chord-chart"></div>
    <div ref="tooltip" class="tooltip" style="opacity: 0"></div>
  </div>
</template>

<script setup>
import * as d3 from "d3";
import { onMounted, ref, defineEmits } from "vue";

const emit = defineEmits(['entity-changed', 'link-filter-changed']);

const chart = ref(null);
const tooltip = ref(null);
const dataRef = ref(null);

const selectedEntity = ref("Mar de la Vida OJSC");

const entities = [
  "Mar de la Vida OJSC",
  "979893388",
  "Oceanfront Oasis Inc Carriers",
  "8327",
];

const allLinkTypes = [
  "membership",
  "partnership",
  "ownership",
  "family_relationship",
  "missing",
];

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

const CENTRAL_ENTITY_COLOR = "#E74C3C";

onMounted(async () => {
  try {
    const response = await fetch("/MC1.json");
    if (!response.ok) throw new Error("Failed to load MC1.json");
    const data = await response.json();

    const allNodeTypes = [
      "person", "organization", "company", "political_organization",
      "location", "vessel", "event", "movement", "unknown"
    ];

    data.allNodeTypes = allNodeTypes;
    data.nodes = data.nodes.map((n) => ({...n, id: String(n.id)}));
    data.links = data.links.map((l) => ({
      source: String(typeof l.source === "object" ? l.source.id : l.source),
      target: String(typeof l.target === "object" ? l.target.id : l.target),
      relationship: l.relationship || l.relation || l.type || "missing",
    }));

    dataRef.value = data;
    renderChord(selectedEntity.value, null);
  } catch (err) {
    console.error("Error loading dataset:", err);
  }
});

function handleEntityChange() {
  emit('entity-changed', selectedEntity.value);
  emit('link-filter-changed', null);
  updateChord();
}

function updateChord() {
  d3.select(chart.value).selectAll("*").remove();
  renderChord(selectedEntity.value, null);
}

function renderChord(entity, activeKey = null) {
  const data = dataRef.value;
  if (!data) return;
  entity = String(entity);

  const links = data.links || [];
  const nodes = data.nodes || [];
  const nodeMap = new Map(nodes.map(n => [n.id, n]));

  const linksToAggregate = links.filter(link => {
    return link.source === entity || link.target === entity;
  });

  const linkDetailMap = Object.fromEntries(
      allLinkTypes.map(t => [t, Object.fromEntries(data.allNodeTypes.map(nt => [nt, 0]))])
  );
  const countsByRelationship = Object.fromEntries(allLinkTypes.map((t) => [t, 0]));

  for (const link of linksToAggregate) {
    const relationship = link.relationship ?? "missing";

    const otherId = link.source === entity ? link.target : link.source;
    const otherNode = nodeMap.get(otherId);
    const nodeType = otherNode?.type ?? 'unknown';

    if (countsByRelationship.hasOwnProperty(relationship)) {
      countsByRelationship[relationship]++;
    } else {
      countsByRelationship["missing"]++;
    }

    if (linkDetailMap[relationship] && linkDetailMap[relationship][nodeType] !== undefined) {
      linkDetailMap[relationship][nodeType]++;
    } else if (linkDetailMap["missing"]) {
      linkDetailMap["missing"][nodeType]++;
    }
  }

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

  const chordKeys = [entity, ...filteredRelationships];
  const relationshipLabels = filteredRelationships.map((t) => linkDisplayLabels[t] || t.replace(/_/g, " "));
  const labels = [entity, ...relationshipLabels];

  renderVisualization(matrix, labels, chordKeys, entity, linkDetailMap);
}

function renderVisualization(matrix, labels, chordKeys, entity, linkDetailMap) {
  const colors = d3
      .scaleOrdinal()
      .domain(allLinkTypes)
      .range(linkColors.range());

  const width = 700;
  const height = 650;
  const radius = Math.min(width, height) / 2 - 70;
  const innerRadius = radius * 0.7;
  const outerRadius = radius * 0.85;

  const svg = d3
      .select(chart.value)
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .attr("width", "100%")
      .attr("height", "650px")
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

  svg
      .append("g")
      .selectAll("path")
      .data(chord.groups)
      .join("path")
      .attr("fill", (d, i) => {
        if (i === 0) return CENTRAL_ENTITY_COLOR;
        return colors(chordKeys[i]);
      })
      .attr("stroke", (d, i) => {
        if (i === 0) return d3.rgb(CENTRAL_ENTITY_COLOR).darker();
        return d3.rgb(colors(chordKeys[i])).darker();
      })
      .attr("d", arc)
      .attr("stroke-width", 1)
      .on("mouseover", function (event, d) {
        d3.select(this).attr("fill-opacity", 0.9);
        t.transition().duration(200).style("opacity", 0.95);

        const content = d.index === 0
            ? `<strong>${labels[d.index]}</strong>`
            : `<strong>${labels[d.index]}</strong><br/>Total: ${d.value}`;

        t.html(content)
            .style("left", `${event.clientX + 12}px`)
            .style("top", `${event.clientY - 12}px`);
      })
      .on("mouseout", function (event, d) {
        d3.select(this).attr("fill-opacity", 1);
        t.transition().duration(200).style("opacity", 0);
      });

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
        d3.select(this).style("font-weight", "700");
        t.transition().duration(200).style("opacity", 0.95);
        t.html(`<strong>${labels[d.index]}</strong><br/>Connections: ${d.value}`)
            .style("left", `${event.clientX + 12}px`)
            .style("top", `${event.clientY - 12}px`);
      })
      .on("mouseout", function (event, d) {
        d3.select(this).style("font-weight", "normal");
        t.transition().duration(200).style("opacity", 0);
      });

  svg
      .append("g")
      .attr("fill-opacity", 0.75)
      .selectAll("path")
      .data(chord)
      .join("path")
      .attr("d", ribbon)
      .attr("fill", (d) => {
        return colors(chordKeys[d.target.index]);
      })
      .attr("stroke", (d) => d3.rgb(colors(chordKeys[d.target.index])).darker())
      .on("click", function(event, d) {
        const relationshipKey = chordKeys[d.target.index];
        emit('link-filter-changed', relationshipKey);
      })
      .on("mouseover", function (event, d) {
        d3.select(this).attr("fill-opacity", 1);
        t.transition().duration(200).style("opacity", 0.95);

        const key = chordKeys[d.target.index];
        const detail = linkDetailMap[key];

        let detailHtml = `<strong>${labels[d.target.index]}</strong><br/>Total: ${d.source.value}`;

        if (detail) {
          const sortedTypes = Object.entries(detail)
              .filter(([, count]) => count > 0)
              .sort((a, b) => b[1] - a[1]);

          detailHtml += '<hr style="margin: 4px 0; border-color: #555;">';

          sortedTypes.forEach(([type, count]) => {
            detailHtml += `${type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' ')}: ${count}<br>`;
          });
        }

        t.html(detailHtml)
            .style("left", `${event.clientX + 12}px`)
            .style("top", `${event.clientY - 12}px`);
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

.tooltip {
  position: fixed;
  background: rgba(0, 0, 0, 0.75);
  color: #fff;
  padding: 6px 10px;
  border-radius: 4px;
  pointer-events: none;
  font-size: 13px;
  line-height: 1.3;
}
</style>
