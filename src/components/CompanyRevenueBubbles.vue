<template>
  <div class="dual-view">
    <!-- LEFT: summary (bubbles + controls) -->
    <div class="left-panel">
      <div class="controls">
        <label for="bubbleCount">Number of bubbles:</label>
        <select id="bubbleCount" v-model.number="selectedBubbleCount" @change="updateChart">
          <option :value="10">10</option>
          <option :value="20">20</option>
          <option :value="50">50</option>
        </select>

        <label for="metric" style="margin-left: 18px;">Show bubbles by:</label>
        <select id="metric" v-model="selectedMetric" @change="updateChart">
          <option value="revenue">Company Revenue (OMU)</option>
          <option value="companyOwners">Companies by # of Owners</option>
          <option value="companyContacts">Companies by # of Contacts</option>
        </select>
      </div>

      <div ref="chartContainer" class="bubble-chart"></div>
    </div>

    <!-- RIGHT: details (network) -->
    <div class="right-panel">
      <div v-if="!selectedNodeId" class="placeholder">
        <p>Select a bubble on the left to inspect its network</p>
      </div>

      <div v-else class="network-wrapper">
        <div class="network-header">
          <strong>Network: </strong> {{ selectedNodeId }}
          <button @click="clearNetwork" class="clear-btn">Clear</button>
        </div>
        <div ref="networkContainer" class="network-chart"></div>
      </div>
    </div>
  </div>
</template>

<script>
import * as d3 from "d3";

export default {
  name: "DualBubbleNetwork",
  data() {
    return {
      datasetUrl: "public/MC3.json",
      width: 800,
      height: 600,
      // network panel size (right)
      netWidth: 800,
      netHeight: 600,

      maxBubbles: 50,
      selectedBubbleCount: 50,
      selectedMetric: "revenue",

      dataCache: null,
      selectedNodeId: null,

      // simulation references so we can stop them when re-rendering
      bubbleSimulation: null,
      networkSimulation: null,
    };
  },

  mounted() {
    // initial render
    this.fetchData();
    // optional: make left and right sizes responsive to container
    window.addEventListener("resize", this.handleResize);
    this.handleResize();
  },

  beforeUnmount() {
    window.removeEventListener("resize", this.handleResize);
    this.stopBubbleSimulation();
    this.stopNetworkSimulation();
  },

  methods: {
    handleResize() {
      // measure left container and right container if present and update sizes
      const left = this.$refs.chartContainer;
      if (left) {
        const rect = left.getBoundingClientRect();
        this.width = Math.max(200, Math.round(rect.width));
        this.height = Math.max(200, Math.round(rect.height));
      }
      const right = this.$refs.networkContainer;
      if (right) {
        const rect = right.getBoundingClientRect();
        this.netWidth = Math.max(200, Math.round(rect.width));
        this.netHeight = Math.max(200, Math.round(rect.height));
      }
    },

    stopBubbleSimulation() {
      if (this.bubbleSimulation) {
        this.bubbleSimulation.stop();
        this.bubbleSimulation = null;
      }
    },

    stopNetworkSimulation() {
      if (this.networkSimulation) {
        this.networkSimulation.stop();
        this.networkSimulation = null;
      }
    },

    async fetchData() {
      try {
        const res = await fetch(this.datasetUrl);
        if (!res.ok) throw new Error("Failed to fetch dataset");
        const data = await res.json();
        this.dataCache = data;
        this.createBubbleChart(data);
      } catch (err) {
        console.error("Failed to load data:", err);
      }
    },

    updateChart() {
      this.maxBubbles = Number(this.selectedBubbleCount);
      if (this.dataCache) this.createBubbleChart(this.dataCache);
      else this.fetchData();
    },

    // ---------- BUBBLE CHART ----------
    createBubbleChart(data) {
      // stop previous simulation to avoid leaks
      this.stopBubbleSimulation();

      // compute items according to selectedMetric
      let items = [];
      let valueLabel = "";

      if (this.selectedMetric === "revenue") {
        valueLabel = "Revenue (OMU)";
        items = (data.nodes || [])
            .filter(d => d.type && d.type[0] === "Company" && !isNaN(+d.revenue_omu?.[0]))
            .map(d => ({
              id: d.id?.[0] ?? "Unknown",
              country: d.country?.[0] ?? "Unknown",
              value: +d.revenue_omu[0],
              nodeType: "Company",
            }));
      } else if (this.selectedMetric === "companyOwners") {
        valueLabel = "Owners";
        const companies = (data.nodes || []).filter(d => d.type && d.type[0] === "Company");
        const links = data.links || [];
        const ownerLinks = links.filter(l => l.type && l.type[0] && l.type[0].toLowerCase().includes("beneficial"));
        const counts = d3.rollup(
            ownerLinks,
            v => new Set(v.map(x => Array.isArray(x.target) ? x.target[0] : x.target)).size,
            d => Array.isArray(d.source) ? d.source[0] : d.source
        );
        items = companies.map(c => ({
          id: c.id?.[0] ?? "Unknown",
          country: c.country?.[0] ?? "Unknown",
          value: counts.get(c.id?.[0]) || 0,
          nodeType: "Company",
        }));
      } else if (this.selectedMetric === "companyContacts") {
        valueLabel = "Contacts";
        const companies = (data.nodes || []).filter(d => d.type && d.type[0] === "Company");
        const links = data.links || [];
        const contactLinks = links.filter(l => l.type && l.type[0] && l.type[0].toLowerCase().includes("contact"));
        const counts = d3.rollup(
            contactLinks,
            v => v.length,
            d => Array.isArray(d.source) ? d.source[0] : d.source
        );
        items = companies.map(c => ({
          id: c.id?.[0] ?? "Unknown",
          country: c.country?.[0] ?? "Unknown",
          value: counts.get(c.id?.[0]) || 0,
          nodeType: "Company",
        }));
      }

      // ensure deterministic: sort and slice
      items = items.sort((a, b) => b.value - a.value).slice(0, this.maxBubbles);

      // radius scale
      const maxVal = items.length ? d3.max(items, d => d.value) : 1;
      const radiusScale = d3.scaleSqrt().domain([0, maxVal]).range([6, 80]);

      // color by country
      const color = d3.scaleOrdinal(d3.schemeTableau10);

      // clear container
      d3.select(this.$refs.chartContainer).selectAll("*").remove();

      // svg
      const svg = d3.select(this.$refs.chartContainer)
          .append("svg")
          .attr("width", this.width)
          .attr("height", this.height)
          .style("width", "100%")
          .style("height", "100%");

      // tooltip in container coordinates
      const tooltip = d3.select(this.$refs.chartContainer)
          .append("div")
          .attr("class", "tooltip")
          .style("opacity", 0);

      // seed positions so they don't start stacked
      items.forEach(d => {
        d.x = Math.random() * this.width;
        d.y = Math.random() * this.height;
      });

      // simulation
      const simulation = d3.forceSimulation(items)
          .force("charge", d3.forceManyBody().strength(5))
          .force("center", d3.forceCenter(this.width / 2, this.height / 2))
          .force("collision", d3.forceCollide().radius(d => radiusScale(d.value) + 2).iterations(2));

      this.bubbleSimulation = simulation;

      // nodes
      const nodesG = svg.append("g").attr("class", "nodes");
      const circles = nodesG.selectAll("circle")
          .data(items, d => d.id)
          .join("circle")
          .attr("r", d => radiusScale(d.value))
          .attr("fill", d => color(d.country))
          .attr("stroke", "#fff")
          .attr("stroke-width", 1.2)
          .style("cursor", "pointer")
          .on("mouseover", function (event, d) {
            tooltip.transition().duration(160).style("opacity", 1);
            // value text contextual
            let valueText = "";
            if (this.selectedMetric === "revenue") {
              valueText = `Revenue: ${d3.format(",.0f")(d.value)} OMU`;
            } else if (this.selectedMetric === "companyOwners") {
              valueText = `${d.value} ${d.value === 1 ? "Owner" : "Owners"}`;
            } else if (this.selectedMetric === "companyContacts") {
              valueText = `${d.value} ${d.value === 1 ? "Contact" : "Contacts"}`;
            }

            // use container-relative placement
            const contRect = event.currentTarget.closest(".bubble-chart").getBoundingClientRect();
            tooltip.html(`<strong>${d.id}</strong><br/>Country: ${d.country}<br/>${valueText}`)
                .style("left", (event.clientX - contRect.left + 10) + "px")
                .style("top", (event.clientY - contRect.top - 28) + "px");
            d3.select(this).attr("stroke", "#000").attr("stroke-width", 2);
          }.bind(this))
          .on("mousemove", function (event) {
            const contRect = event.currentTarget.closest(".bubble-chart").getBoundingClientRect();
            tooltip.style("left", (event.clientX - contRect.left + 10) + "px")
                .style("top", (event.clientY - contRect.top - 28) + "px");
          })
          .on("mouseout", function () {
            tooltip.transition().duration(200).style("opacity", 0);
            d3.select(this).attr("stroke", "#fff").attr("stroke-width", 1.2);
          })
          .on("click", (event, d) => {
            // select node and build network on the right
            this.selectedNodeId = d.id;
            // pass whole dataCache so network can query nodes/links
            this.createNetworkChart(d.id, this.dataCache);
          })
          .call(d3.drag()
              .on("start", (event, d) => {
                if (!event.active) simulation.alphaTarget(0.3).restart();
                d.fx = d.x; d.fy = d.y;
              })
              .on("drag", (event, d) => {
                d.fx = event.x; d.fy = event.y;
              })
              .on("end", (event, d) => {
                if (!event.active) simulation.alphaTarget(0);
                d.fx = null; d.fy = null;
              })
          );

      // labels (small)
      const labels = svg.append("g").attr("class", "labels")
          .selectAll("text")
          .data(items, d => d.id)
          .join("text")
          .text(d => d.id)
          .attr("font-size", "10px")
          .attr("text-anchor", "middle")
          .style("pointer-events", "none");

      // on tick: clamp inside area
      simulation.on("tick", () => {
        circles
            .attr("cx", d => {
              const r = radiusScale(d.value);
              d.x = Math.max(r, Math.min(this.width - r, d.x));
              return d.x;
            })
            .attr("cy", d => {
              const r = radiusScale(d.value);
              d.y = Math.max(r, Math.min(this.height - r, d.y));
              return d.y;
            });

        labels.attr("x", d => d.x).attr("y", d => d.y + 3);
      });
    },

    // ---------- NETWORK CHART ----------
    createNetworkChart(nodeId, data) {
      // stop previous network simulation
      this.stopNetworkSimulation();

      // clear network container
      d3.select(this.$refs.networkContainer).selectAll("*").remove();

      if (!data) {
        console.warn("No data available for network creation");
        return;
      }

      // normalize helper
      const normalizeId = (v) => (Array.isArray(v) ? v[0] : v);

      // collect links that are connected to nodeId (either as source or target)
      const allLinks = data.links || [];
      const relatedLinks = allLinks.filter(l => {
        const s = normalizeId(l.source);
        const t = normalizeId(l.target);
        return s === nodeId || t === nodeId;
      });

      // if there are no direct links, try searching links where node appears as source (some datasets differ)
      // (already covered by previous filter)

      // collect unique node IDs from relatedLinks plus the selected node
      const nodeIdSet = new Set([nodeId]);
      relatedLinks.forEach(l => {
        nodeIdSet.add(normalizeId(l.source));
        nodeIdSet.add(normalizeId(l.target));
      });

      // map nodeId => node object (from data.nodes), fallback to a basic stub
      const nodesMap = new Map();
      (data.nodes || []).forEach(n => {
        const id = normalizeId(n.id);
        if (nodeIdSet.has(id)) {
          nodesMap.set(id, {
            id,
            raw: n,
            type: (n.type && n.type[0]) || "Unknown",
            country: (n.country && n.country[0]) || "Unknown",
            revenue: n.revenue_omu ? +n.revenue_omu[0] : null,
          });
        }
      });

      // add any missing nodes from the set (stubs)
      nodeIdSet.forEach(id => {
        if (!nodesMap.has(id)) {
          nodesMap.set(id, { id, raw: null, type: "Unknown", country: "Unknown", revenue: null });
        }
      });

      // build arrays for D3
      const nodes = Array.from(nodesMap.values());
      const links = relatedLinks.map(l => ({
        source: normalizeId(l.source),
        target: normalizeId(l.target),
        type: l.type && l.type[0] ? l.type[0] : "link"
      }));

      // sizing and color rules
      const companyRadius = d => {
        if (d.revenue != null && !isNaN(d.revenue)) return Math.max(6, Math.sqrt(d.revenue) / 10000);
        // fallback radius for companies with no revenue
        return 12;
      };

      const typeColor = (t) => {
        if (!t) return "#888";
        if (t.toLowerCase().includes("company")) return "#1f77b4";
        if (t.toLowerCase().includes("beneficial")) return "#ff7f0e";
        if (t.toLowerCase().includes("contact")) return "#2ca02c";
        return "#7f7f7f";
      };

      // svg
      const svg = d3.select(this.$refs.networkContainer)
          .append("svg")
          .attr("width", this.netWidth)
          .attr("height", this.netHeight)
          .style("width", "100%")
          .style("height", "100%");

      // tooltip
      const tooltip = d3.select(this.$refs.networkContainer)
          .append("div")
          .attr("class", "tooltip")
          .style("opacity", 0);

      // link elements
      const linkG = svg.append("g").attr("class", "links");
      const nodeG = svg.append("g").attr("class", "nodes");

      // create simulation
      const sim = d3.forceSimulation(nodes)
          .force("link", d3.forceLink(links).id(d => d.id).distance(80).strength(1))
          .force("charge", d3.forceManyBody().strength(-200))
          .force("center", d3.forceCenter(this.netWidth / 2, this.netHeight / 2))
          .force("collision", d3.forceCollide().radius(d => {
            if (d.type && d.type.toLowerCase().includes("company")) return companyRadius(d) + 6;
            return 14;
          }));

      this.networkSimulation = sim;

      // draw links
      const linkEls = linkG.selectAll("line")
          .data(links)
          .join("line")
          .attr("stroke", "#999")
          .attr("stroke-width", 1.5);

      // draw nodes
      const nodeEls = nodeG.selectAll("g.node")
          .data(nodes, d => d.id)
          .join(enter => {
            const g = enter.append("g").attr("class", "node");
            g.append("circle")
                .attr("r", d => d.type && d.type.toLowerCase().includes("company") ? companyRadius(d) : 10)
                .attr("fill", d => typeColor(d.type))
                .attr("stroke", d => d.id === nodeId ? "#000" : "#fff")
                .attr("stroke-width", d => d.id === nodeId ? 2.5 : 1.2);
            g.append("text")
                .text(d => d.id)
                .attr("font-size", 10)
                .attr("text-anchor", "middle")
                .attr("dy", d => (d.type && d.type.toLowerCase().includes("company") ? 2 : 3));
            return g;
          });

      // interactions & tooltips
      nodeEls.on("mouseover", function (event, d) {
        tooltip.transition().duration(150).style("opacity", 1);
        const contRect = event.currentTarget.closest(".network-chart").getBoundingClientRect();
        const valueLines = [];
        if (d.type && d.type.toLowerCase().includes("company")) {
          valueLines.push(d.revenue != null ? `Revenue: ${d3.format(",.0f")(d.revenue)} OMU` : `Revenue: N/A`);
          // compute owners & contacts counts for this company from the dataset
          const linksAll = data.links || [];
          const ownerCount = new Set(linksAll.filter(l => {
            const s = normalizeId(l.source), t = normalizeId(l.target);
            return s === d.id && l.type && l.type[0] && l.type[0].toLowerCase().includes("beneficial");
          }).map(x => normalizeId(x.target))).size;
          const contactCount = linksAll.filter(l => {
            const s = normalizeId(l.source);
            return s === d.id && l.type && l.type[0] && l.type[0].toLowerCase().includes("contact");
          }).length;
          valueLines.push(`${ownerCount} ${ownerCount === 1 ? "Owner" : "Owners"}`);
          valueLines.push(`${contactCount} ${contactCount === 1 ? "Contact" : "Contacts"}`);
        } else {
          // for owners/contacts show their types & link count
          const linksAll = data.links || [];
          const connected = linksAll.filter(l => {
            const s = normalizeId(l.source), t = normalizeId(l.target);
            return s === d.id || t === d.id;
          }).length;
          valueLines.push(`${connected} ${connected === 1 ? "Link" : "Links"}`);
        }

        tooltip.html(`<strong>${d.id}</strong><br/>Type: ${d.type}<br/>${d.country}<br/>${valueLines.join("<br/>")}`)
            .style("left", (event.clientX - contRect.left + 10) + "px")
            .style("top", (event.clientY - contRect.top - 28) + "px");
      }).on("mousemove", function (event) {
        const contRect = event.currentTarget.closest(".network-chart").getBoundingClientRect();
        tooltip.style("left", (event.clientX - contRect.left + 10) + "px")
            .style("top", (event.clientY - contRect.top - 28) + "px");
      }).on("mouseout", function () {
        tooltip.transition().duration(120).style("opacity", 0);
      }).on("dblclick", (event, d) => {
        // make double-click drill-down: replace right panel with the dblclicked node's network
        this.selectedNodeId = d.id;
        this.createNetworkChart(d.id, data);
      });

      // dragging
      nodeEls.call(d3.drag()
          .on("start", (event, d) => {
            if (!event.active) sim.alphaTarget(0.3).restart();
            d.fx = d.x; d.fy = d.y;
          })
          .on("drag", (event, d) => {
            d.fx = event.x; d.fy = event.y;
          })
          .on("end", (event, d) => {
            if (!event.active) sim.alphaTarget(0);
            d.fx = null; d.fy = null;
          })
      );

      // simulation tick
      sim.on("tick", () => {
        linkEls
            .attr("x1", d => getNodeX(d.source))
            .attr("y1", d => getNodeY(d.source))
            .attr("x2", d => getNodeX(d.target))
            .attr("y2", d => getNodeY(d.target));

        nodeEls.attr("transform", d => `translate(${d.x = clampX(d.x)},${d.y = clampY(d.y)})`);
      });

      // helpers inside createNetworkChart
      const idToNode = new Map(nodes.map(n => [n.id, n]));
      const getNodeX = (ref) => {
        const n = typeof ref === "object" ? ref : idToNode.get(ref);
        return n ? n.x : 0;
      };
      const getNodeY = (ref) => {
        const n = typeof ref === "object" ? ref : idToNode.get(ref);
        return n ? n.y : 0;
      };
      const clampX = (x) => Math.max(10, Math.min(this.netWidth - 10, x));
      const clampY = (y) => Math.max(10, Math.min(this.netHeight - 10, y));
    },

    clearNetwork() {
      this.selectedNodeId = null;
      d3.select(this.$refs.networkContainer).selectAll("*").remove();
      this.stopNetworkSimulation();
    },

  },
};
</script>

<style scoped>
.dual-view {
  display: flex;
  flex-direction: row;
  align-items: stretch; /* 🔥 ensures both panels are the same height */
  width: 100%;
  height: 85vh; /* or 100%, or any height you prefer */
  box-sizing: border-box;
}

.left-panel,
.right-panel {
  flex: 1 1 0;
  display: flex;
  flex-direction: column;
  height: 100%; /* 🔥 both panels now take full container height */
  box-sizing: border-box;
}

.left-panel {
  border-right: 1px solid #ddd;
  background: #fafafa;
}

.controls {
  padding: 8px 10px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #fff;
  border-bottom: 1px solid #eee;
}

.bubble-chart {
  flex: 1;
  position: relative;
  background: #fafafa;
  width: 100%;
  height: 100%; /* 🔥 ensures full fill */
  overflow: hidden;
}

.right-panel {
  background: #fff;
  border-left: 1px solid #e6e6e6;
  padding: 8px;
}

.network-wrapper {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.network-chart {
  flex: 1;
  width: 100%;
  height: 100%;
  background: #fbfbfb;
  border: 1px dashed #eee;
  position: relative;
}

.placeholder {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #888;
  font-style: italic;
}

.tooltip {
  position: absolute;
  background-color: rgba(0,0,0,0.82);
  color: white;
  padding: 6px 10px;
  border-radius: 4px;
  font-size: 12px;
  pointer-events: none;
  z-index: 20;
  white-space: nowrap;
}
</style>
