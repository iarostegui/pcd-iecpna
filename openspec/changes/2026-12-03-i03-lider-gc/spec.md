# Escenarios I03

| ID | Given | When | Then |
| --- | --- | --- | --- |
| I03-01 | Dos Personas homónimas con distinto documento | El digitador busca al líder por el documento de la ficha | Se muestra la Persona correspondiente a ese tipo y número |
| I03-02 | El documento no tiene Persona registrada | Se intenta iniciar captura GC | Se solicita registrar primero su Ficha de Persona |
| I03-03 | Una Persona previa fue registrada por otro digitador de la misma sede | El digitador actual vincula una ficha GC | La ficha GC queda con su propia autoría y la Persona previa permanece intacta |
| I03-04 | Existe una captura previa del Grupo Crecer | El digitador marca que el grupo ya existe | Se muestra el grupo junto a su líder para verificación |
| I03-05 | La ficha consigna capacidad y cantidad de integrantes distintas | El digitador guarda | Se preservan ambos valores en campos separados |
| I03-06 | Un digitador tiene sede fija | Registra una ficha GC sobre una Persona existente | Se usa su sede de sesión y el actor autenticado |
