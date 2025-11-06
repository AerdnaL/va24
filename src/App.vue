<template>
  <div id="app">
    <b-container class="d-flex justify-content-center mt-5">
      <b-row>
        <b-col>
          <h1>Project Visualization Dashboard</h1>
        </b-col>
      </b-row>
    </b-container>

    <ChordDiagram
        @entity-changed="updatePrimaryEntity"
        @link-filter-changed="updateRelationshipFilter" />
    <ForceNetwork
        :primary-entity-id="primaryEntity"
        :link-filter-key="activeRelationshipFilter" />
  </div>
</template>

<script>
import ChordDiagram from "@/components/ChordDiagram.vue";
import ForceNetwork from "@/components/ForceNetwork.vue";

export default {
  name: 'App',
  components: {ChordDiagram, ForceNetwork},
  data(){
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
