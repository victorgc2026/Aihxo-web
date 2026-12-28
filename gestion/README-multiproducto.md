# AIHXO Gestión — pedidos multiproducto (pruebas)

## Qué cambia
- Pedido normal/personalizado con referencias de cualquier familia, técnica y personalización por línea.
- Alta de referencias sin stock y reserva parcial: la cantidad libre baja al asignar material; no se crean existencias ficticias. Se usa el modelo histórico de stock disponible de AIHXO.
- En Compras, necesidades por referencia/proveedor, stock libre, en camino y unidades por comprar. Recepción de compras por lotes asigna automáticamente unidades a líneas nuevas; el botón Regularizar existencias permite asignar material registrado mediante ajuste manual.
- Ficha y Producción muestran unidades asignadas frente a solicitadas; se bloquea el avance a producción hasta asignar todas. Diseño y preparación del archivo se pueden hacer antes.
- Cancelación antes de producción devuelve las reservas de líneas v2; una cancelación tras empezar producción no devuelve material potencialmente consumido.
- Categorías adicionales en modelos, productos y stock. Se conserva el alta clásica de personalizados y el catálogo de producto terminado.

## Límites deliberados
- Las tazas del módulo de sublimación mantienen su inventario histórico separado (mug_models). No duplicar sus referencias en artículos base hasta preparar una migración de existencias conciliada. Los nuevos artículos no textiles pueden registrarse directamente en el flujo multiproducto.
- Los pedidos históricos mantienen sus reglas de reserva originales. El seguimiento del progreso de producción sigue siendo por pedido, aunque la disponibilidad se controla por línea.
- El modo Catálogo (producto terminado) sigue requiriendo stock; para encargos nuevos sin stock usar Personalizado.
- No se cambia el sitio público, ni se publican productos automáticamente. No se han aplicado SQL ni cambios en producción.

## Despliegue seguro
1. Hacer copia verificable de base de datos y congelar cambios concurrentes durante el despliegue.
2. En un entorno de Supabase de pruebas con el esquema actual, ejecutar gestion/sql/20261228_pedidos_multiproducto.sql. Es una transacción; no borra tablas ni reescribe pedidos existentes. Añade RPCs invoker autenticadas y una protección de pedidos v2. Conserva los RPC antiguos; actualiza receive_stock_batch.
3. Probar acceso con un administrador y un no administrador, compras, recepciones parciales, pedidos históricos y reservas en paralelo en el entorno de pruebas.
4. Publicar el frontend de la rama solo en el entorno de pruebas enlazado a esa base. Nunca apuntar una preview a la base real para registrar pedidos ficticios.
5. Tras validar, autorizar la migración en producción y actualizar el frontend. Si falla antes de permitir pedidos v2, restaurar la versión anterior de receive_stock_batch y retirar las funciones/triggers v2; después de registrar pedidos v2, no retirar el soporte a sus reservas sin conciliar sus líneas.

## Tests locales
En gestion/tests-multiproducto: npm ci && npm test. Los tests usan PGlite (esquema sintético y datos ficticios) y jsdom para la lógica del formulario, sin depender de Supabase ni de usuarios reales. Ensayo adicional: réplica local del esquema, índices, triggers y políticas RLS reales (sin datos de producción, con identidades ficticias). Se validaron también las vistas finales de Compras y Producción que reemplazaban a módulos antiguos. No equivale a crear una rama gestionada de Supabase ni a navegar con una cuenta real.
