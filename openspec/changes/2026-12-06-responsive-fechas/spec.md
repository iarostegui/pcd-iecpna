# Especificación
Dada una ficha con fecha informada, cuando el valor es anterior a 1900, igual o posterior a hoy en Lima, inexistente o precede al nacimiento donde corresponda, se informa el campo y se impide el guardado. Dadas fechas de consulta, se admite hoy y se rechaza el rango invertido. Dada una pantalla existente, los controles se ajustan al ancho disponible sin cambiar su orden lógico.

Dada una coincidencia de DNI en una ficha Persona activa de la sede de sesión, cuando el digitador elige vincularla, se registra una nueva ficha con la misma Persona, se preserva el consolidado y se guarda lo digitado en la nueva ficha. Si elige alta independiente, se aplica el sufijo. Se rechaza el vínculo cuando la ficha está anulada, pertenece a otra sede o su DNI base difiere.

La grilla base conserva una columna en smartphone, también en horizontal, dos en tablet y tres en laptop o PC cuando el ancho CSS alcanza 1080 px.
