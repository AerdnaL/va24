<template>
  <div class="force-graph-container">
    <!-- Control Panel -->
    <div class="controls-panel">
      <div class="control-group">
        <label>Filter by Type:</label>
        <select v-model="filterType" @change="updateVisualization">
          <option value="all">All</option>
          <option value="Company">Companies</option>
          <option value="Beneficial Owner">Beneficial Owners</option>
          <option value="Company Contacts">Contacts</option>
        </select>
      </div>

      <div class="control-group">
        <label>Min Anomaly Score:</label>
        <input
            type="range"
            v-model="minAnomalyScore"
            min="0"
            max="10"
            step="0.5"
            @input="updateVisualization"
        />
        <span>{{ minAnomalyScore }}</span>
      </div>

      <div class="control-group">
        <label>Min Revenue:</label>
        <input
            type="range"
            v-model="minRevenue"
            min="0"
            max="300000000"
            step="10000000"
            @input="updateVisualization"
        />
        <span>${{ (minRevenue / 1000000).toFixed(0) }}M</span>
      </div>

      <div class="control-group">
        <button @click="resetZoom" class="btn-reset">Reset Zoom</button>
        <button @click="highlightAnomalies" class="btn-highlight">Highlight Top Anomalies</button>
      </div>
    </div>

    <!-- Legend -->
    <div class="legend">
      <h4>Legend</h4>
      <div class="legend-item">
        <svg width="20" height="20">
          <circle cx="10" cy="10" r="8" fill="#4a90e2" stroke="#fff" stroke-width="2"/>
        </svg>
        <span>Company</span>
      </div>
      <div class="legend-item">
        <svg width="20" height="20">
          <rect x="2" y="2" width="16" height="16" fill="#50c878" stroke="#fff" stroke-width="2"/>
        </svg>
        <span>Beneficial Owner</span>
      </div>
      <div class="legend-item">
        <svg width="20" height="20">
          <path d="M 10 2 L 18 10 L 10 18 L 2 10 Z" fill="#9b59b6" stroke="#fff" stroke-width="2"/>
        </svg>
        <span>Contact</span>
      </div>
      <div class="legend-item">
        <div class="color-gradient"></div>
        <span>Anomaly Score (Low → High)</span>
      </div>
      <div class="legend-item">
        <svg width="40" height="20">
          <line x1="0" y1="10" x2="40" y2="10" stroke="#3498db" stroke-width="2"/>
        </svg>
        <span>Beneficial Owner Link</span>
      </div>
      <div class="legend-item">
        <svg width="40" height="20">
          <line x1="0" y1="10" x2="40" y2="10" stroke="#9b59b6" stroke-width="2"/>
        </svg>
        <span>Contact Link</span>
      </div>
      <div class="legend-item">
        <svg width="40" height="20">
          <line x1="0" y1="10" x2="40" y2="10" stroke="#e74c3c" stroke-width="2" stroke-dasharray="5,5"/>
        </svg>
        <span>Cross-Country Link</span>
      </div>
    </div>

    <!-- Info Panel -->
    <div v-if="selectedNode" class="info-panel">
      <button @click="selectedNode = null" class="close-btn">×</button>
      <h3>{{ selectedNode.id }}</h3>
      <div class="info-content">
        <p><strong>Type:</strong> {{ selectedNode.type }}</p>
        <p><strong>Country:</strong> {{ selectedNode.country || 'Unknown' }}</p>
        <p v-if="selectedNode.revenue_omu !== 'Unknown'">
          <strong>Revenue:</strong> ${{ formatRevenue(selectedNode.revenue_omu) }}
        </p>
        <p v-else><strong>Revenue:</strong> Unknown</p>
        <p v-if="selectedNode.product_services">
          <strong>Products/Services:</strong> {{ selectedNode.product_services }}
        </p>
        <p><strong>Anomaly Score:</strong>
          <span :style="{ color: getAnomalyColor(selectedNode.anomalyScore) }">
            {{ selectedNode.anomalyScore.toFixed(1) }}/10
          </span>
        </p>
        <p><strong>Connections:</strong> {{ selectedNode.connections }}</p>

        <div v-if="selectedNode.anomalyReasons.length > 0" class="anomaly-reasons">
          <strong>🚨 Red Flags:</strong>
          <ul>
            <li v-for="(reason, idx) in selectedNode.anomalyReasons" :key="idx">
              {{ reason }}
            </li>
          </ul>
        </div>
      </div>
    </div>

    <!-- Graph Container -->
    <div ref="graphContainer" class="graph-svg-container"></div>

    <!-- Stats Panel -->
    <div class="stats-panel">
      <h4>Network Statistics</h4>
      <p><strong>Total Entities:</strong> {{ stats.totalNodes }}</p>
      <p><strong>Visible:</strong> {{ stats.visibleNodes }}</p>
      <p><strong>High Risk (>7):</strong> <span class="high-risk">{{ stats.highRisk }}</span></p>
      <p><strong>Medium Risk (4-7):</strong> <span class="medium-risk">{{ stats.mediumRisk }}</span></p>
      <p><strong>Connections:</strong> {{ stats.totalLinks }}</p>
    </div>
  </div>
</template>

<script>
import * as d3 from "d3";

export default {
  name: "ForceGraph1",
  data() {
    return {
      datasetUrl: "public/MC3lite.json", // Vite serves from project root
      width: 0,
      height: 0,
      data: null,
      simulation: null,
      svg: null,
      g: null,
      zoom: null,
      selectedNode: null,
      filterType: 'all',
      minAnomalyScore: 0,
      minRevenue: 0,
      stats: {
        totalNodes: 0,
        visibleNodes: 0,
        highRisk: 0,
        mediumRisk: 0,
        totalLinks: 0
      }
    };
  },
  methods: {
    calculateAnomalyScore(node, allNodes, links) {
      let score = 0;
      const reasons = [];

      // Handle array format for id
      const nodeId = Array.isArray(node.id) ? node.id[0] : node.id;
      node.id = nodeId; // Normalize to string

      // Handle array format for other fields
      node.country = Array.isArray(node.country) ? node.country[0] : node.country;
      node.type = Array.isArray(node.type) ? node.type[0] : node.type;
      node.product_services = Array.isArray(node.product_services) ? node.product_services[0] : node.product_services;
      node.revenue_omu = Array.isArray(node.revenue_omu) ? node.revenue_omu[0] : node.revenue_omu;

      // 1. Missing data penalty
      if (node.revenue_omu === 'Unknown' || !node.revenue_omu) {
        score += 2;
        reasons.push("Missing revenue data");
      }
      if (!node.product_services || node.product_services === '') {
        score += 1.5;
        reasons.push("No product/service description");
      }

      // 2. Entity type mismatch - CRITICAL ANOMALY
      if (node.type === 'Beneficial Owner' && typeof node.revenue_omu === 'number' && node.revenue_omu > 1000000) {
        score += 5;
        reasons.push("🚨 CRITICAL: Beneficial Owner with $" + (node.revenue_omu / 1000000).toFixed(1) + "M revenue (should be individual)");
      }

      // 3. Geographic anomalies
      if (nodeId && (nodeId.toLowerCase().includes('lake') || nodeId.toLowerCase().includes('chad'))
          && (nodeId.toLowerCase().includes('fish') || nodeId.toLowerCase().includes('catch'))) {
        score += 4;
        reasons.push("🚨 Landlocked location with fishing operations");
      }

      if (nodeId && nodeId.toLowerCase().includes('guinea')) {
        score += 2;
        reasons.push("High-risk IUU region (Gulf of Guinea)");
      }

      // 4. Connectivity anomalies
      const connections = links.filter(l =>
          (Array.isArray(l.source) ? l.source[0] : l.source.id || l.source) === nodeId ||
          (Array.isArray(l.target) ? l.target[0] : l.target.id || l.target) === nodeId
      ).length;

      node.connections = connections;

      if (connections > 6) {
        score += 2;
        reasons.push("Hub entity with " + connections + " connections");
      }
      if (connections === 0) {
        score += 1;
        reasons.push("Isolated entity (no connections)");
      }

      // 5. Revenue anomalies
      if (typeof node.revenue_omu === 'number') {
        if (node.revenue_omu > 200000000) {
          score += 2.5;
          reasons.push("Very high revenue ($" + (node.revenue_omu / 1000000).toFixed(0) + "M)");
        }

        // Ornamental fish with massive revenue
        if (node.product_services && node.product_services.toLowerCase().includes('ornamental')
            && node.revenue_omu > 100000000) {
          score += 3;
          reasons.push("Unusually high revenue for ornamental fish sector");
        }
      }

      // 6. High-value species
      if (node.product_services &&
          (node.product_services.toLowerCase().includes('tuna') ||
              node.product_services.toLowerCase().includes('yellowfin'))) {
        score += 1.5;
        reasons.push("High-value species (tuna) - often targeted by IUU");
      }

      // 7. Vague business description
      if (node.type === 'Company' && (!node.product_services || node.product_services.toLowerCase().includes('unknown'))) {
        score += 2;
        reasons.push("Vague or missing business description");
      }

      // 8. "Conservation" or "Marine" in name but unknown operations
      if (nodeId && (nodeId.toLowerCase().includes('marine') || nodeId.toLowerCase().includes('conservation'))
          && (!node.product_services || node.product_services === 'Unknown')) {
        score += 2.5;
        reasons.push("Conservation/Marine entity with hidden operations (potential greenwashing)");
      }

      node.anomalyScore = Math.min(score, 10);
      node.anomalyReasons = reasons;

      return node;
    },

    getNodeShape(type) {
      switch (type) {
        case 'Company':
          return 'circle';
        case 'Beneficial Owner':
          return 'square';
        case 'Company Contacts':
          return 'diamond';
        default:
          return 'circle';
      }
    },

    getAnomalyColor(score) {
      const colorScale = d3.scaleSequential(d3.interpolateYlOrRd)
          .domain([0, 10]);
      return colorScale(score);
    },

    getNodeSize(node) {
      if (typeof node.revenue_omu === 'number') {
        const scale = d3.scaleSqrt()
            .domain([0, 310000000])
            .range([5, 30]);
        return scale(node.revenue_omu);
      }
      return 8;
    },

    drawNode(selection) {
      selection.each(function (d) {
        const node = d3.select(this);
        node.selectAll("*").remove();

        const size = this.parentNode.__data__.nodeSize;
        const shape = this.parentNode.__data__.shape;
        const color = this.parentNode.__data__.color;
        const hasBorder = this.parentNode.__data__.hasBorder;

        if (shape === 'circle') {
          node.append('circle')
              .attr('r', size)
              .attr('fill', color)
              .attr('stroke', hasBorder ? '#e74c3c' : '#fff')
              .attr('stroke-width', hasBorder ? 3 : 2);
        } else if (shape === 'square') {
          const squareSize = size * 1.8;
          node.append('rect')
              .attr('x', -squareSize / 2)
              .attr('y', -squareSize / 2)
              .attr('width', squareSize)
              .attr('height', squareSize)
              .attr('fill', color)
              .attr('stroke', hasBorder ? '#e74c3c' : '#fff')
              .attr('stroke-width', hasBorder ? 3 : 2);
        } else if (shape === 'diamond') {
          const diamondSize = size * 2;
          const path = `M 0,${-diamondSize} L ${diamondSize},0 L 0,${diamondSize} L ${-diamondSize},0 Z`;
          node.append('path')
              .attr('d', path)
              .attr('fill', color)
              .attr('stroke', hasBorder ? '#e74c3c' : '#fff')
              .attr('stroke-width', hasBorder ? 3 : 2);
        }
      });
    },

    isCrossCountryLink(link, nodeMap) {
      const sourceNode = nodeMap.get(Array.isArray(link.source) ? link.source[0] : link.source.id || link.source);
      const targetNode = nodeMap.get(Array.isArray(link.target) ? link.target[0] : link.target.id || link.target);

      if (sourceNode && targetNode && sourceNode.country && targetNode.country) {
        return sourceNode.country !== targetNode.country;
      }
      return false;
    },

    createForceGraph(data) {
      console.log('Creating force graph...');

      // Clear existing
      d3.select(this.$refs.graphContainer).select("svg").remove();

      if (!data || !data.nodes || !data.links) {
        console.error('Invalid data structure:', data);
        return;
      }

      console.log('Processing', data.nodes.length, 'nodes and', data.links.length, 'links');

      // Calculate anomaly scores
      data.nodes = data.nodes.map(node => this.calculateAnomalyScore(node, data.nodes, data.links));

      // Create node map
      const nodeMap = new Map(data.nodes.map(d => [d.id, d]));

      // Process links - handle array format
      const links = data.links.map(d => ({
        source: Array.isArray(d.source) ? d.source[0] : d.source,
        target: Array.isArray(d.target) ? d.target[0] : d.target,
        type: Array.isArray(d.type) ? d.type[0] : d.type
      }));

      console.log('Processed links:', links.length);

      // Filter data
      let filteredNodes = data.nodes;
      if (this.filterType !== 'all') {
        filteredNodes = filteredNodes.filter(n => n.type === this.filterType);
      }
      filteredNodes = filteredNodes.filter(n =>
          n.anomalyScore >= this.minAnomalyScore &&
          (typeof n.revenue_omu !== 'number' || n.revenue_omu >= this.minRevenue)
      );

      console.log('Filtered to', filteredNodes.length, 'nodes');

      const filteredNodeIds = new Set(filteredNodes.map(n => n.id));
      const filteredLinks = links.filter(l =>
          filteredNodeIds.has(l.source) && filteredNodeIds.has(l.target)
      );

      console.log('Filtered to', filteredLinks.length, 'links');

      // Update stats
      this.updateStats(data.nodes, filteredNodes, links);

      // Create SVG
      const svg = d3.select(this.$refs.graphContainer)
          .append("svg")
          .attr("width", this.width)
          .attr("height", this.height)
          .style("background", "#fafafa");

      this.svg = svg;
      console.log('SVG created:', this.width, 'x', this.height);

      // Add zoom
      const g = svg.append("g");
      this.g = g;

      this.zoom = d3.zoom()
          .scaleExtent([0.1, 10])
          .on("zoom", (event) => {
            g.attr("transform", event.transform);
          });

      svg.call(this.zoom);

      // Create simulation
      this.simulation = d3.forceSimulation(filteredNodes)
          .force("link", d3.forceLink(filteredLinks)
              .id(d => d.id)
              .distance(80))
          .force("charge", d3.forceManyBody().strength(-300))
          .force("center", d3.forceCenter(this.width / 2, this.height / 2))
          .force("collision", d3.forceCollide().radius(d => this.getNodeSize(d) + 5));

      console.log('Simulation created');

      // Create links
      const link = g.append("g")
          .attr("class", "links")
          .selectAll("line")
          .data(filteredLinks)
          .join("line")
          .attr("stroke", d => {
            if (this.isCrossCountryLink(d, nodeMap)) return "#e74c3c";
            return d.type === "Beneficial Owner" ? "#3498db" : "#9b59b6";
          })
          .attr("stroke-width", d => this.isCrossCountryLink(d, nodeMap) ? 2.5 : 2)
          .attr("stroke-opacity", 0.6)
          .attr("stroke-dasharray", d => this.isCrossCountryLink(d, nodeMap) ? "5,5" : "0");

      console.log('Links created:', link.size());

      // Create nodes
      const node = g.append("g")
          .attr("class", "nodes")
          .selectAll("g")
          .data(filteredNodes)
          .join("g")
          .call(this.drag(this.simulation))
          .on("click", (event, d) => {
            event.stopPropagation();
            this.selectedNode = d;
          })
          .on("mouseover", function (event, d) {
            d3.select(this).select("circle, rect, path")
                .attr("stroke-width", 4);
          })
          .on("mouseout", function (event, d) {
            const hasBorder = d.type === 'Beneficial Owner' &&
                typeof d.revenue_omu === 'number' &&
                d.revenue_omu > 1000000;
            d3.select(this).select("circle, rect, path")
                .attr("stroke-width", hasBorder ? 3 : 2);
          });

      console.log('Node groups created:', node.size());

      // Add shapes to nodes
      node.each(function (d) {
        d.nodeSize = this.getNodeSize(d);
        d.shape = this.getNodeShape(d.type);
        d.color = this.getAnomalyColor(d.anomalyScore);
        d.hasBorder = d.type === 'Beneficial Owner' &&
            typeof d.revenue_omu === 'number' &&
            d.revenue_omu > 1000000;
      }.bind(this));

      node.append("g")
          .attr("class", "node-shape")
          .call(this.drawNode.bind(this));

      // Add labels for high anomaly nodes
      node.filter(d => d.anomalyScore > 7)
          .append("text")
          .text(d => d.id)
          .attr("x", 12)
          .attr("y", 3)
          .attr("font-size", "10px")
          .attr("fill", "#333")
          .attr("pointer-events", "none");

      // Add tooltips
      node.append("title")
          .text(d => `${d.id}\nType: ${d.type}\nAnomaly: ${d.anomalyScore.toFixed(1)}/10\nConnections: ${d.connections}`);

      console.log('Node shapes and labels added');

      // Simulation tick
      this.simulation.on("tick", () => {
        link
            .attr("x1", d => d.source.x)
            .attr("y1", d => d.source.y)
            .attr("x2", d => d.target.x)
            .attr("y2", d => d.target.y);

        node.attr("transform", d => `translate(${d.x},${d.y})`);
      });

      console.log('Graph rendering complete!');
    },

    updateStats(allNodes, visibleNodes, links) {
      this.stats.totalNodes = allNodes.length;
      this.stats.visibleNodes = visibleNodes.length;
      this.stats.highRisk = visibleNodes.filter(n => n.anomalyScore > 7).length;
      this.stats.mediumRisk = visibleNodes.filter(n => n.anomalyScore >= 4 && n.anomalyScore <= 7).length;
      this.stats.totalLinks = links.length;
    },

    updateVisualization() {
      if (this.data) {
        this.createForceGraph(this.data);
      }
    },

    resetZoom() {
      this.svg.transition()
          .duration(750)
          .call(this.zoom.transform, d3.zoomIdentity);
    },

    highlightAnomalies() {
      this.minAnomalyScore = 7;
      this.updateVisualization();
    },

    formatRevenue(revenue) {
      if (typeof revenue !== 'number') return 'Unknown';
      return (revenue / 1000000).toFixed(2) + 'M';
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

    fetchData() {
      // Set dimensions based on container
      this.width = this.$refs.graphContainer.clientWidth || 1400;
      this.height = this.$refs.graphContainer.clientHeight || 900;

      console.log('Fetching data from:', this.datasetUrl);
      console.log('Container dimensions:', this.width, this.height);

      fetch(this.datasetUrl)
          .then(response => {
            if (!response.ok) {
              throw new Error('Network response was not ok: ' + response.status);
            }
            return response.json();
          })
          .then(data => {
            console.log('Data loaded successfully:', data);
            console.log('Nodes:', data.nodes?.length, 'Links:', data.links?.length);
            this.data = data;
            this.createForceGraph(data);
          })
          .catch(error => {
            console.error('Error fetching JSON:', error);
            alert('Could not load data. Please check:\n1. File is at /public/MC3lite.json\n2. File path in component\n3. Browser console for errors');
          });
    },

    handleResize() {
      this.width = this.$refs.graphContainer.clientWidth || 1400;
      this.height = this.$refs.graphContainer.clientHeight || 900;
      if (this.data) {
        this.createForceGraph(this.data);
      }
    }
  },
  mounted() {
    this.$nextTick(() => {
      this.fetchData();
      window.addEventListener('resize', this.handleResize);
    });
  },
  beforeUnmount() {
    if (this.simulation) {
      this.simulation.stop();
    }
    window.removeEventListener('resize', this.handleResize);
  }
};
</script>

<style scoped>
.force-graph-container {
  position: relative;
  width: 100%;
  height: 100vh;
  background: #f5f5f5;
}

.graph-svg-container {
  width: 100%;
  height: 100%;
}

.controls-panel {
  position: absolute;
  top: 20px;
  left: 20px;
  background: white;
  padding: 20px;
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
  z-index: 1000;
  max-width: 300px;
}

.control-group {
  margin-bottom: 15px;
}

.control-group label {
  display: block;
  font-weight: bold;
  margin-bottom: 5px;
  font-size: 14px;
}

.control-group select,
.control-group input[type="range"] {
  width: 100%;
  padding: 5px;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.control-group span {
  margin-left: 10px;
  font-weight: bold;
  color: #3498db;
}

.btn-reset,
.btn-highlight {
  width: 100%;
  padding: 8px;
  margin-top: 5px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-weight: bold;
  transition: background 0.3s;
}

.btn-reset {
  background: #3498db;
  color: white;
}

.btn-reset:hover {
  background: #2980b9;
}

.btn-highlight {
  background: #e74c3c;
  color: white;
}

.btn-highlight:hover {
  background: #c0392b;
}

.legend {
  position: absolute;
  top: 20px;
  right: 20px;
  background: white;
  padding: 15px;
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
  z-index: 1000;
  max-width: 250px;
}

.legend h4 {
  margin: 0 0 10px 0;
  font-size: 16px;
}

.legend-item {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
  font-size: 13px;
}

.legend-item svg {
  margin-right: 10px;
}

.color-gradient {
  width: 40px;
  height: 15px;
  background: linear-gradient(to right, #ffffcc, #ffeda0, #feb24c, #f03b20);
  border: 1px solid #ddd;
  margin-right: 10px;
}

.info-panel {
  position: absolute;
  bottom: 20px;
  left: 20px;
  background: white;
  padding: 20px;
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
  z-index: 1000;
  max-width: 400px;
  max-height: 500px;
  overflow-y: auto;
}

.info-panel h3 {
  margin: 0 0 15px 0;
  color: #2c3e50;
  font-size: 18px;
}

.info-content p {
  margin: 8px 0;
  font-size: 14px;
}

.close-btn {
  position: absolute;
  top: 10px;
  right: 10px;
  background: none;
  border: none;
  font-size: 24px;
  cursor: pointer;
  color: #95a5a6;
}

.close-btn:hover {
  color: #e74c3c;
}

.anomaly-reasons {
  margin-top: 15px;
  padding: 10px;
  background: #fff3cd;
  border-left: 4px solid #e74c3c;
  border-radius: 4px;
}

.anomaly-reasons ul {
  margin: 10px 0 0 0;
  padding-left: 20px;
}

.anomaly-reasons li {
  margin: 5px 0;
  font-size: 13px;
}

.stats-panel {
  position: absolute;
  bottom: 20px;
  right: 20px;
  background: white;
  padding: 15px;
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
  z-index: 1000;
  min-width: 200px;
}

.stats-panel h4 {
  margin: 0 0 10px 0;
  font-size: 16px;
}

.stats-panel p {
  margin: 5px 0;
  font-size: 14px;
}

.high-risk {
  color: #e74c3c;
  font-weight: bold;
}

.medium-risk {
  color: #f39c12;
  font-weight: bold;
}
</style>
