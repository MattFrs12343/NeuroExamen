<?php
/**
 * Paginación opcional para los listados GET.
 *
 * Contrato:
 *  - Sin `page` en la query: el endpoint devuelve el array plano de siempre
 *    (compatibilidad total con frontend viejo / backend viejo).
 *  - Con `page`: devuelve `{ items, total, page, pageSize, totalPages }`.
 *
 * `pageSize` (o `limit`) es opcional: por defecto 15 y techo 100. El techo
 * evita que un cliente pida la tabla entera con ?pageSize=999999 y anule la
 * paginación. `page` fuera de rango se ajusta a la última página válida
 * (mismo comportamiento que /api/orders).
 */

const PAGINATION_DEFAULT_PAGE_SIZE = 15;
const PAGINATION_MAX_PAGE_SIZE     = 100;

/**
 * Devuelve la configuración de paginación si el cliente la pidió, o null.
 *
 * @param array $params $_GET del endpoint
 * @return array{page:int,pageSize:int}|null
 */
function pagination_request(array $params): ?array {
    if (!isset($params['page']) || $params['page'] === '') return null;

    $page = filter_var(
        $params['page'],
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]
    );
    if ($page === false) $page = 1;

    $rawSize = $params['pageSize'] ?? $params['limit'] ?? PAGINATION_DEFAULT_PAGE_SIZE;
    $pageSize = filter_var(
        $rawSize,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1, 'max_range' => PAGINATION_MAX_PAGE_SIZE]]
    );
    if ($pageSize === false) $pageSize = PAGINATION_DEFAULT_PAGE_SIZE;

    return ['page' => $page, 'pageSize' => $pageSize];
}

/**
 * Calcula la ventana real a consultar una vez conocido el total de filas.
 * Si la página pedida se pasó de la última disponible, se devuelve la última
 * (así un borrado en la página N no deja al cliente en una página vacía).
 *
 * @param array{page:int,pageSize:int} $pagination
 * @return array{page:int,pageSize:int,offset:int,totalPages:int}
 */
function pagination_window(array $pagination, int $total): array {
    $pageSize   = $pagination['pageSize'];
    $totalPages = max(1, (int) ceil($total / $pageSize));
    $page       = min($pagination['page'], $totalPages);
    return [
        'page'       => $page,
        'pageSize'   => $pageSize,
        'offset'     => ($page - 1) * $pageSize,
        'totalPages' => $totalPages,
    ];
}

/**
 * Arma la respuesta JSON paginada.
 *
 * @param array $items filas ya formateadas para el frontend
 * @param array{page:int,pageSize:int,offset:int,totalPages:int} $window
 * @return array{items:array,total:int,page:int,pageSize:int,totalPages:int}
 */
function pagination_response(array $items, int $total, array $window): array {
    return [
        'items'      => $items,
        'total'      => $total,
        'page'       => $window['page'],
        'pageSize'   => $window['pageSize'],
        'totalPages' => $window['totalPages'],
    ];
}
