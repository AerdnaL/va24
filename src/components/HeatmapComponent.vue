<template>
  <div class="heatmap-container">
    <!-- Axis selectors -->
    <div class="controls">
      <label>
        X-axis:
        <select v-model="xField" @change="updateHeatmap">
          <option value="country">Country</option>
          <option value="revenue">Revenue</option>
          <option value="type">Node Type</option>
        </select>
      </label>

      <label>
        Y-axis:
        <select v-model="yField" @change="updateHeatmap">
          <option value="country">Country</option>
          <option value="revenue">Revenue</option>
          <option value="type">Node Type</option>
        </select>
      </label>
    </div>

    <div ref="heatmapContainer" class="heatmap"></div>
  </div>
</template>

<script>
import * as d3 from "d3";

export default {
  name: "CountryRevenueHeatmap",
  data() {
    return {
      datasetUrl: "public/MC3.json",
      width: window.innerWidth - 100, // fill most of page width
      height: 600,                    // full fixed height
      margin: { top: 60, right: 50, bottom: 150, left: 180 },
      binsCount: 19,
      xField: "revenue",
      yField: "country",
      rawData: null,
    };
  },

  methods: {
    async fetchData() {
      const response = await fetch(this.datasetUrl);
      const data = await response.json();
      this.rawData = data.nodes.filter(d => d.type && d.type[0]);
      this.updateHeatmap();
    },

    updateHeatmap() {
      d3.select(this.$refs.heatmapContainer).selectAll("*").remove();
      this.createHeatmap(this.rawData, this.xField, this.yField);
    },

    createHeatmap(nodes, xField, yField) {
      const svg = d3
          .select(this.$refs.heatmapContainer)
          .append("svg")
          .attr("width", this.width)
          .attr("height", this.height); // ✅ ensure height applies to SVG


      // Helper: extract field value
      const getFieldValue = (d, field) => {
        if (field === "country") return d.country ? d.country[0] : "Unknown";
        if (field === "type") return d.type ? d.type[0] : "Unknown";
        if (field === "revenue") {
          const val = d.revenue_omu && typeof d.revenue_omu[0] === "number" ? d.revenue_omu[0] : NaN;
          return isNaN(val) ? "Missing" : val;
        }
        return "Unknown";
      };

      // Handle revenue binning if used
      const validRevenue = nodes
          .map(d => getFieldValue(d, "revenue"))
          .filter(v => typeof v === "number");

      const maxRevenue = d3.max(validRevenue);
      const step = maxRevenue / this.binsCount;

      const revenueBins = d3.range(this.binsCount).map(i => ({
        range: [i * step, (i + 1) * step],
        label: `${d3.format(".2s")(i * step)} - ${d3.format(".2s")((i + 1) * step)}`
      }));
      revenueBins.push({ range: [NaN, NaN], label: "Missing" });

      // Build domains for axes
      const buildDomain = (field) => {
        if (field === "country") {
          return Array.from(new Set(nodes.map(d => getFieldValue(d, "country"))));
        } else if (field === "type") {
          return Array.from(new Set(nodes.map(d => getFieldValue(d, "type"))));
        } else if (field === "revenue") {
          return revenueBins.map(b => b.label);
        }
      };

      const xDomain = buildDomain(xField);
      const yDomain = buildDomain(yField);

      // Build count matrix
      const counts = [];
      for (const yVal of yDomain) {
        for (const xVal of xDomain) {
          const count = nodes.filter(d => {
            const xv = getFieldValue(d, xField);
            const yv = getFieldValue(d, yField);

            const inRevenueBin = (val, label) => {
              if (label === "Missing") return val === "Missing";
              const bin = revenueBins.find(b => b.label === label);
              return typeof val === "number" &&
                  val >= bin.range[0] &&
                  val < bin.range[1];
            };

            const matchX = xField === "revenue" ? inRevenueBin(xv, xVal) : xv === xVal;
            const matchY = yField === "revenue" ? inRevenueBin(yv, yVal) : yv === yVal;
            return matchX && matchY;
          }).length;

          counts.push({ xVal, yVal, count });
        }
      }

      // Scales
      const x = d3.scaleBand()
          .domain(xDomain)
          .range([this.margin.left, this.width - this.margin.right])
          .padding(0.05);

      const y = d3.scaleBand()
          .domain(yDomain)
          .range([this.height - this.margin.bottom, this.margin.top]) // ✅ full 600px height
          .padding(0.05);


      const color = d3.scaleSequential()
          .interpolator(d3.interpolateReds)
          .domain([0, d3.max(counts, d => d.count) || 1]);

      // Draw cells
      svg.selectAll("rect")
          .data(counts)
          .enter()
          .append("rect")
          .attr("x", d => x(d.xVal))
          .attr("y", d => y(d.yVal))
          .attr("width", x.bandwidth())
          .attr("height", y.bandwidth())
          .attr("fill", d => (d.count > 0 ? color(d.count) : "#f0f0f0"))
          .append("title")
          .text(d => `${yField}: ${d.yVal}\n${xField}: ${d.xVal}\nCount: ${d.count}`);

      // Axes
      svg.append("g")
          .attr("transform", `translate(0,${this.height - this.margin.bottom})`)
          .call(d3.axisBottom(x))
          .selectAll("text")
          .attr("transform", "rotate(-45)")
          .style("text-anchor", "end")
          .style("font-size", "10px");

      svg.append("g")
          .attr("transform", `translate(${this.margin.left},0)`)
          .call(d3.axisLeft(y))
          .selectAll("text")
          .style("font-size", "10px");

      // Axis labels
      svg.append("text")
          .attr("x", this.width / 2)
          .attr("y", this.height - 50)
          .attr("text-anchor", "middle")
          .text(xField.charAt(0).toUpperCase() + xField.slice(1));

      svg.append("text")
          .attr("transform", "rotate(-90)")
          .attr("x", -this.height / 2)
          .attr("y", 30)
          .attr("text-anchor", "middle")
          .text(yField.charAt(0).toUpperCase() + yField.slice(1));
    },
  },
  mounted() {
    this.fetchData();
  },
};
</script>

<style>
.heatmap-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%; /* full page width */
}

.controls {
  display: flex;
  gap: 20px;
  margin-bottom: 15px;
  font-family: sans-serif;
}

select {
  margin-left: 5px;
  padding: 3px;
}

.heatmap {
  width: 100%;
  height: 600px; /* fixed height */
  overflow-x: auto;
}

rect:hover {
  stroke: black;
  stroke-width: 1.5px;
}

svg {
  width: 100%;
  height: 100%;
}
</style>
