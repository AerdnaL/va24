<template>
  <div class="bubble-container">
    <!-- Controls -->
    <div class="controls">
      <label for="bubbleCount">Number of bubbles: </label>
      <select id="bubbleCount" v-model="selectedBubbleCount" @change="updateChart">
        <option value="10">10</option>
        <option value="20">20</option>
        <option value="50">50</option>
      </select>

      <label for="metric" style="margin-left: 20px;">Show bubbles by: </label>
      <select id="metric" v-model="selectedMetric" @change="updateChart">
        <option value="revenue">Company Revenue (OMU)</option>
        <option value="companyOwners">Companies by Number of Owners</option>
        <option value="companyContacts">Companies by Number of Contacts</option>
      </select>
    </div>

    <!-- Chart -->
    <div ref="chartContainer" class="bubble-chart"></div>
  </div>
</template>

<script>
import * as d3 from "d3";

export default {
  name: "DynamicBubbleChart",
  data() {
    return {
      datasetUrl: "public/MC3.json",
      width: 800,
      height: 600,
      maxBubbles: 50,
      selectedBubbleCount: 50,
      selectedMetric: "revenue", // default metric
      dataCache: null,
    };
  },
  methods: {
    async createBubbleChart(data) {
      let items = [];
      let valueLabel = ""; // 👈 this will store the correct tooltip label

      // --- 1️⃣ Decide which metric to visualize ---
      if (this.selectedMetric === "revenue") {
        valueLabel = "Revenue (OMU)";
        items = data.nodes
            .filter(d => d.type[0] === "Company" && !isNaN(+d.revenue_omu[0]))
            .map(d => ({
              id: d.id[0],
              group: d.country[0],
              value: +d.revenue_omu[0],
            }));
      }
      else if (this.selectedMetric === "companyOwners") {
        valueLabel = "Owners";
        const companies = data.nodes.filter(d => d.type[0] === "Company");
        const links = data.links;

        const ownerLinks = links.filter(
            l => l.type && l.type[0].toLowerCase().includes("beneficial")
        );

        // Count unique owners per company
        const counts = d3.rollup(
            ownerLinks,
            v => new Set(v.map(x => Array.isArray(x.target) ? x.target[0] : x.target)).size,
            d => Array.isArray(d.source) ? d.source[0] : d.source
        );

        items = companies.map(d => ({
          id: d.id[0],
          group: d.country[0],
          value: counts.get(d.id[0]) || 0,
        }));
      }
      else if (this.selectedMetric === "companyContacts") {
        valueLabel = "Contacts";
        const companies = data.nodes.filter(d => d.type[0] === "Company");
        const links = data.links;

        const contactLinks = links.filter(
            l => l.type && l.type[0].toLowerCase().includes("contact")
        );

        const counts = d3.rollup(
            contactLinks,
            v => v.length,
            d => Array.isArray(d.source) ? d.source[0] : d.source
        );

        items = companies.map(d => ({
          id: d.id[0],
          group: d.country[0],
          value: counts.get(d.id[0]) || 0,
        }));
      }

      // --- 2️⃣ Sort & limit ---
      items = items
          .sort((a, b) => b.value - a.value)
          .slice(0, this.maxBubbles);

      // --- 3️⃣ Scales ---
      const radiusScale = d3.scaleSqrt()
          .domain([0, d3.max(items, d => d.value)])
          .range([5, 80]);

      const color = d3.scaleOrdinal(d3.schemeTableau10);
      const formatNumber = d3.format(",.0f");

      // --- 4️⃣ Clear chart ---
      d3.select(this.$refs.chartContainer).selectAll("*").remove();

      // --- 5️⃣ SVG ---
      const svg = d3.select(this.$refs.chartContainer)
          .append("svg")
          .attr("width", this.width)
          .attr("height", this.height);

      // --- 6️⃣ Tooltip ---
      const tooltip = d3.select(this.$refs.chartContainer)
          .append("div")
          .attr("class", "tooltip")
          .style("opacity", 0);

      // --- 7️⃣ Force simulation ---
      const simulation = d3.forceSimulation(items)
          .force("charge", d3.forceManyBody().strength(5))
          .force("center", d3.forceCenter(this.width / 2, this.height / 2))
          .force("collision", d3.forceCollide().radius(d => radiusScale(d.value) + 2));

      // --- 8️⃣ Draw bubbles ---
      const node = svg.selectAll("circle")
          .data(items)
          .join("circle")
          .attr("r", d => radiusScale(d.value))
          .attr("fill", d => color(d.group))
          .attr("stroke", "#fff")
          .attr("stroke-width", 1.5)
          .on("mouseover", function (event, d) {
            tooltip.transition().duration(200).style("opacity", 1);

            // 🧠 Choose correct tooltip text based on metric
            let valueText = "";
            if (valueLabel.includes("Revenue")) {
              valueText = `${valueLabel}: ${formatNumber(d.value)} OMU`;
            } else {
              const plural = d.value === 1 ? valueLabel.slice(0, -1) : valueLabel;
              valueText = `${valueLabel}: ${formatNumber(d.value)} ${plural}`;
            }

            tooltip.html(`
            <strong>${d.id}</strong><br/>
            Country: ${d.group}<br/>
            ${valueText}
          `);
          })
          .on("mousemove", function (event) {
            const rect = event.currentTarget.closest(".bubble-chart").getBoundingClientRect();
            tooltip
                .style("left", event.clientX - rect.left + 10 + "px")
                .style("top", event.clientY - rect.top - 28 + "px");
          })
          .on("mouseout", function () {
            tooltip.transition().duration(300).style("opacity", 0);
          })
          .call(this.drag(simulation));

      // --- 9️⃣ Labels ---
      const label = svg.selectAll("text")
          .data(items)
          .join("text")
          .text(d => d.id)
          .attr("font-size", "10px")
          .attr("text-anchor", "middle")
          .style("pointer-events", "none");

      // 🔟 Keep in bounds
      simulation.on("tick", () => {
        node
            .attr("cx", d => (d.x = Math.max(radiusScale(d.value), Math.min(this.width - radiusScale(d.value), d.x))))
            .attr("cy", d => (d.y = Math.max(radiusScale(d.value), Math.min(this.height - radiusScale(d.value), d.y))));
        label
            .attr("x", d => d.x)
            .attr("y", d => d.y + 3);
      });
    },

    drag(simulation) {
      function dragstarted(event, d) {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      }
      function dragged(event, d) {
        d.fx = event.x;
        d.fy = event.y;
      }
      function dragended(event, d) {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      }
      return d3.drag()
          .on("start", dragstarted)
          .on("drag", dragged)
          .on("end", dragended);
    },

    async fetchData() {
      const response = await fetch(this.datasetUrl);
      const data = await response.json();
      this.dataCache = data;
      this.createBubbleChart(data);
    },

    updateChart() {
      this.maxBubbles = Number(this.selectedBubbleCount);
      if (this.dataCache) this.createBubbleChart(this.dataCache);
      else this.fetchData();
    },
  },

  mounted() {
    this.fetchData();
  },
};
</script>

<style>
.bubble-container {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.controls {
  margin-bottom: 10px;
}

.bubble-chart {
  width: 800px;
  height: 600px;
  position: relative;
  background: #fafafa;
  font-family: sans-serif;
}

.tooltip {
  position: absolute;
  background-color: rgba(0, 0, 0, 0.85);
  color: white;
  padding: 8px 10px;
  border-radius: 4px;
  font-size: 12px;
  pointer-events: none;
  transition: opacity 0.2s ease;
}
</style>
