<template>
  <div class="force-container">
    <svg ref="svg"></svg>
    <div ref="tooltip" class="tooltip" style="opacity: 0"></div>
  </div>
</template>

<script setup>
import * as d3 from "d3";
import { ref, onMounted } from "vue";

const svg = ref(null);
const tooltip = ref(null);
const dataRef = ref(null);

const suspectEntities = [
  "Mar de la Vida OJSC",
  "979893388",
  "Oceanfront Oasis Inc Carriers",
  "8327",
];

// Node color scale by type
const colors = d3.scaleOrdinal()
    .domain([
      "person", "organization", "company", "political_organization",
      "location", "vessel", "event", "movement", "unknown"
    ])
    .range([
      "#3498DB", "#9B59B6", "#1ABC9C", "#E67E22",
      "#2ECC71", "#F1C40F", "#E74C3C", "#8E44AD", "#95A5A6"
    ]);

onMounted(async () => {
  const response = await fetch("/MC1.json");
  const data = await response.json();

  // Normalize IDs
  data.nodes = data.nodes.map(n => ({ ...n, id: String(n.id) }));
  data.links = data.links.map(l => ({
    source: String(typeof l.source === "object" ? l.source.id : l.source),
    target: String(typeof l.target === "object" ? l.target.id : l.target),
    relationship: l.relationship || l.relation || l.type || "missing"
  }));

  // ✅ Extract subgraph around suspects (1-hop neighbors)
  const suspectSet = new Set(suspectEntities.map(String));
  const neighborSet = new Set();

  const filteredLinks = data.links.filter(link => {
    if (suspectSet.has(link.source) || suspectSet.has(link.target)) {
      neighborSet.add(link.source);
      neighborSet.add(link.target);
      return true;
    }
    return false;
  });

  const filteredNodes = data.nodes.filter(n => neighborSet.has(n.id));

  dataRef.value = { nodes: filteredNodes, links: filteredLinks };
  console.log(`Loaded ${filteredNodes.length} nodes and ${filteredLinks.length} links`);
  renderGraph();
});

function renderGraph() {
  const nodes = dataRef.value.nodes;
  const links = dataRef.value.links;

  const width = 900;
  const height = 600;

  const svgEl = d3.select(svg.value)
      .attr("viewBox", [0, 0, width, height])
      .attr("width", "100%")
      .attr("height", height);

  const t = d3.select(tooltip.value);

  // === Force simulation ===
  const simulation = d3.forceSimulation(nodes)
      .force("link", d3.forceLink(links).id(d => d.id).distance(100))
      .force("charge", d3.forceManyBody().strength(-150))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collision", d3.forceCollide().radius(25));

  // === Link color scale ===
  const linkColors = d3.scaleOrdinal()
      .domain(["membership", "partnership", "ownership", "family_relationship", "missing"])
      .range(["#1f77b4", "#2ca02c", "#d62728", "#9467bd", "#ccc"]); // blue, green, red, purple, gray

  // === Define arrow markers ===
  const defs = svgEl.append("defs");
  defs.selectAll("marker")
      .data(["membership", "partnership", "ownership", "family_relationship", "missing"])
      .join("marker")
      .attr("id", d => `arrow-${d}`)
      .attr("viewBox", "0 -5 10 10")
      .attr("refX", 15)
      .attr("refY", 0)
      .attr("markerWidth", 6)
      .attr("markerHeight", 6)
      .attr("orient", "auto")
      .append("path")
      .attr("fill", d => linkColors(d))
      .attr("d", "M0,-5L10,0L0,5");

  // === Draw links ===
  const link = svgEl.append("g")
      .attr("stroke-opacity", 0.8)
      .selectAll("line")
      .data(links)
      .join("line")
      .attr("stroke", d => linkColors(d.relationship))
      .attr("stroke-width", 2)
      .attr("marker-end", d => `url(#arrow-${d.relationship})`);

  // === Draw nodes ===
  const node = svgEl.append("g")
      .selectAll("circle")
      .data(nodes)
      .join("circle")
      .attr("r", d => suspectEntities.includes(d.id) ? 10 : 6)
      .attr("fill", d => colors(d.type || "unknown"))
      .attr("stroke", d => suspectEntities.includes(d.id) ? "#E74C3C" : "#333")
      .attr("stroke-width", d => suspectEntities.includes(d.id) ? 2.5 : 1)
      .call(drag(simulation));

  // === Hover tooltips for nodes ===
  node
      .on("mouseover", function (event, d) {
        d3.select(this).attr("stroke-width", 3);
        const [x, y] = d3.pointer(event, svg.value);
        t.transition().duration(150).style("opacity", 0.95);
        t.html(`
        <strong>${d.id}</strong><br/>
        Type: ${d.type || "unknown"}<br/>
        Country: ${d.country || "N/A"}
      `)
            .style("left", `${x + 12}px`)
            .style("top", `${y - 12}px`);
      })
      .on("mouseout", function () {
        d3.select(this).attr("stroke-width", d => suspectEntities.includes(d.id) ? 2.5 : 1);
        t.transition().duration(200).style("opacity", 0);
      });

  // === Hover tooltips for links ===
  link
      .on("mouseover", function (event, d) {
        d3.select(this).attr("stroke-width", 3);
        const [x, y] = d3.pointer(event, svg.value);
        t.transition().duration(150).style("opacity", 0.95);
        t.html(`
        <strong>Connection</strong><br/>
        Source: ${d.source.id || d.source}<br/>
        Target: ${d.target.id || d.target}<br/>
        Type: ${d.relationship}
      `)
            .style("left", `${x + 12}px`)
            .style("top", `${y - 12}px`);
      })
      .on("mouseout", function () {
        d3.select(this).attr("stroke-width", 2);
        t.transition().duration(200).style("opacity", 0);
      });

  // === Labels for suspects only ===
  const labels = svgEl.append("g")
      .selectAll("text")
      .data(nodes.filter(n => suspectEntities.includes(n.id)))
      .join("text")
      .text(d => d.id)
      .attr("font-size", 12)
      .attr("fill", "#111")
      .attr("dy", -12);

  // === Zoom and Pan ===
  const zoom = d3.zoom()
      .scaleExtent([0.3, 4])
      .on("zoom", (event) => {
        svgEl.selectAll("g").attr("transform", event.transform);
      });
  svgEl.call(zoom);

  // === Update simulation on tick ===
  simulation.on("tick", () => {
    link
        .attr("x1", d => d.source.x)
        .attr("y1", d => d.source.y)
        .attr("x2", d => d.target.x)
        .attr("y2", d => d.target.y);

    node
        .attr("cx", d => d.x)
        .attr("cy", d => d.y);

    labels
        .attr("x", d => d.x)
        .attr("y", d => d.y);
  });
}

// === Drag helpers ===
function drag(simulation) {
  function dragstarted(event) {
    if (!event.active) simulation.alphaTarget(0.3).restart();
    event.subject.fx = event.subject.x;
    event.subject.fy = event.subject.y;
  }
  function dragged(event) {
    event.subject.fx = event.x;
    event.subject.fy = event.y;
  }
  function dragended(event) {
    if (!event.active) simulation.alphaTarget(0);
    event.subject.fx = null;
    event.subject.fy = null;
  }
  return d3.drag()
      .on("start", dragstarted)
      .on("drag", dragged)
      .on("end", dragended);
}
</script>

<style scoped>
.force-container {
  position: relative;
  width: 100%;
  max-width: 1000px;
  margin: 0 auto;
}

svg {
  background: #fafafa;
  border: 1px solid #ddd;
  cursor: grab;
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
