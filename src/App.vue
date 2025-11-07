<template>
  <div id="app">
    <b-container class="d-flex justify-content-center mt-5">
      <b-row>
        <b-col>
          <h1>Visual Analytics 2024 - VAST 2023 MC1</h1>
        </b-col>
      </b-row>
    </b-container>

    <!-- Separation between Title and Chord -->
    <div class="my-5">
      <ChordDiagram
          @entity-changed="updatePrimaryEntity"
          @link-filter-changed="updateRelationshipFilter" />
    </div>

    <!-- Separation between Chord and Force Network -->
    <div class="mt-5">
      <ForceNetwork
          :primary-entity-id="primaryEntity"
          :link-filter-key="activeRelationshipFilter" />
    </div>
  </div>
</template>

<script>
import ChordDiagram from "@/components/ChordDiagram.vue";
import ForceNetwork from "@/components/ForceNetwork.vue";

export default {
  name: 'App',
  components: {ChordDiagram, ForceNetwork},
  data() {
    return {
      // 🎯 1. SHARED STATE: Initial entity for both components
      primaryEntity: "Mar de la Vida OJSC",
      activeRelationshipFilter: null,
      // data: null, // Keep if you load data here, otherwise remove
    };
  },
  methods: {
    // 🎯 2. EVENT HANDLER: Updates the shared state when ChordDiagram emits an event
    updatePrimaryEntity(newEntityId) {
      console.log(`App.vue: Primary entity changed to: ${newEntityId}`);
      this.primaryEntity = newEntityId;
    },
    updateRelationshipFilter(newKey) {
      this.activeRelationshipFilter = newKey; // This updates the prop passed to ForceNetwork
    }
  }
}
</script>

<style>
@import 'bootstrap/dist/css/bootstrap.css';
@import 'bootstrap-vue-next/dist/bootstrap-vue-next.css';
</style>
