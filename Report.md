# The Data

Il dataset si presenta come file JSON contenente nodi e links
Ogni nodo ha come attributi:
- ID: identificatore univoco del nodo
- TYPE: il tipo del nodo, si tratta di un attributo facoltativo che può avere i seguenti valori (person, organization, company, political_organization, location, vessel, event, movement)
- COUNTRY: il paese associato al nodo, valore facoltativo
- DATASET: sempre MC1

Ogni link ha come attributi:
- SOURCE: ID del nodo di origine
- TARGET: ID del nodo destinatario
- TYPE: il tipo di connessione che lega 2 nodi, valore facoltativo che può avere i seguenti valori (membership, partnership, ownership, family_relationship)
- DATASET: sempre MC1

Di tutti questi nodi ve ne sono 4 sospetti, identificati tramite segnalazione all'ente monitoratore: **Mar de la Vida OJSC**, **979893388**, **Oceanfront Oasis Inc Carrie** e **8327**.

Questa la visualizzazione proposta si prefissa come obiettivo l'analisi contestuale di questi 4 nodi e delle relazioni che li collegano con altri nodi, così da poter determinare se effettivamente esistono dei pattern riconducibili alla pesca di frodo e quali essi siano.

# La Visualization ed il suo Design

Per dare una visualizzazione contestuale dei nodi sospetti ho deciso di implementare come primo grafico un **Chord Diagram** che mostra per ogni nodo sospetto il **volume di connessioni** raggruppate per tipo verso altri nodi.
è possibile scegliere quali dei nodi mostrare tramite un menù a tendina

Il secondo grafico che ho scelto è un **Force Network Graph**, con lo scopo di dare all'utente in questo caso una vasta personalizzazione basata su filtri.
Nella sezione a sinistra del grafico infatti è possibile filtrare innanzitutto quali delle 4 principali entità mostrare, è inoltre possibile filtrare il tipo di connessioni a loro collegate in base al tipo, e si può filtrare anche in base al tipo di nodo destinatario della connessione. L'ultimo slider in basso serve per decidere quanto profondo deve essere il livello di connessione, se settato su 1 mostrerà solamente i nodi **direttamente** collegati alle entità sospetta, con il livello 2 è possibile mostrare anche i nodi collegati a quelli dichiarati nel livello 1, in modo da dare uno sguardo più ampio alla rete di connessioni di un nodo sospetto.

Ho scelto di limitare la scelta massima di dimensione a 2 per due problemi principali:
- eccessiva complessità della visualizzazione, andando a perdere il focus sull'entità sospetta.
- problemi prestazionali, dato che il numero di nodi caricato ad ogni step è circa esponenziale la fluidità della rappresentazione verrebbe gravemente impattata.

### Colori utilizzati.

Ho scelto di utilizzare 5 diversi colori per identificare univocamente all'interno della visualizzazione il **tipo di connessione** che lega i nodi:
- Blu per le membership 
- Verde per le partnership
- Arancio per le ownership
- viola per le family_relationship
- grigio nel caso il valore sia mancante

I colori sono coerenti all'interno della visualizzazione, ovvero gli stessi colori che vengono mostrati nel Chord per identificare un tipo di relazione vengono ritrovati anche nel Force graph.

### Forme utilizzate.

Ho fatto uso di forme per identificare i nodi per tipo nel Force Graph.
Avendo già utilizzato i colori per identificare le connessioni tra i nodi, avevo bisogno di un differente metodo grafico per aiutare l'utente a riconoscere i nodi e distinguerli tra di loro a colpo d'occhio.

La prima idea è stata utilizzare dei poligoni coon un numero variabile di lati, ma avendo 9 tipi diversi di nodo (8 tipi elencati sopra più il caso del valore mancante) mi sono reso conto che la differenza tra poligoni con molti lati sarebbe stata difficile da carpire.
Ho deciso quindi di affidarmi a delle icone in formato svg per rappresentare quanto meglio possibile il tipo del nodo, in alcuni casi è stato facile (la persona indicata da una silhouette, la nave rappresentata da una barca effettiva ad esempio); in altri ho cercato di rendere l'idea per quanto possibile (company rappresentata da una valigetta, political organization rappresentata da una bandierina). 
In questo modo è facile capire al volo il tipo di nodo anche se ve ne sono molti contemporaneamente caricati nella visualizzazione

### Interazioni

Per migliorare la qualità della visualizzazione ho deciso di inserire interazione tra i 2 grafici, nello specifico quando la visualizzazione viene caricata entrambi i grafici mostrano lo stesso nodo sospetto e tutte le connessioni che esso ha con altri nodi, se nel chord si decide di cambiare il nodo mostrato anche la visualizzazione nel force cambierà. mostrando solamente il nuovo nodo.

Vi è inoltre la possibilità di premere su uno degli archi del chord diagram, e di conseguenza nel force verranno mostrate solo i link corrispondenti al tipo selezionato

# Stato dell'arte

Cercando il metodo più efficiente per risolvere il mio problema di visualizzazione ho cercato come altri avessero deciso di rappresentare la stessa challenge.

a tal proposito il miglior risultato che sono riuscito a trovare è questa realizzazione di cui lascio un link youtube che ne mostra brevemente la panoramica

https://www.youtube.com/watch?v=XxmUG3hrwvk

# Use Case Example

Come use case possiamo immaginare un utente che come prima cosa esplora il chord diagram, rendendosi conto del volume e di come sono disposte le relazioni tra entità sospetta e vari tipi di collegamento.
Prosegue poi spostandosi sul Force Graph per una visione più dettagliata su una delle entità sospette che ha individuato, e modificando la visualizzazione tramite i filtri disponibili si fa una personale idea su quali possono essere elementi sospetti delle aziende mostrate.