<?php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization");
header("Content-Type: application/json; charset=utf-8");

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

$input = file_get_contents('php://input');
$payload = json_decode($input, true);

if (!is_array($payload)) {
    http_response_code(400);
    echo json_encode([
        'success' => false,
        'message' => 'JSON inválido en la petición.',
        'raw' => $input
    ]);
    exit();
}

if (!isset($payload['title'], $payload['description'], $payload['status'], $payload['endpointUrl'])) {
    http_response_code(400);
    echo json_encode([
        'success' => false,
        'message' => 'Faltan campos obligatorios (title, description, status, endpointUrl).',
        'received' => $payload
    ]);
    exit();
}

$primaryKey            = (string)($payload['primaryKey'] ?? $payload['title'] ?? 'id_proveedor');
$tableName             = preg_replace('/[^a-zA-Z0-9_]/', '', (string)($payload['tableName'] ?? 'pedidos'));
$db                    = (string)($payload['db'] ?? 'test_insumos');
$port                  = (string)($payload['port'] ?? '3306');
$pass                  = (string)($payload['pass'] ?? '');
$host                  = (string)($payload['host'] ?? 'localhost');
$targetServiceEndpoint = (string)($payload['targetServiceEndpoint'] ?? $payload['endpointUrl'] ?? 'http://localhost/myflow/public/api/insumos/proveedores/');
$tsClientFilePath      = trim((string)($payload['tsClientFilePath'] ?? 'clients'), '/\\');

$sessionKey = preg_replace('/[^a-zA-Z0-9_]/', '_', "{$db}_{$tableName}");
$targetServiceTokenVal = $_SESSION['api_tokens'][$sessionKey]
    ?? $_SESSION['api_tokens'][$tableName]
    ?? ($payload['targetServiceToken'] ?? null)
    ?? ($payload['targetServiceTokenVal'] ?? null)
    ?? 'TOKEN_NO_CONFIGURADO';

$entityPascal = ucfirst($tableName ?: 'Api');

$searchDirs = array_filter(array_unique([
    realpath(__DIR__ . '/../clients') ?: (__DIR__ . '/../clients'),
    realpath(__DIR__ . '/../../clients') ?: (__DIR__ . '/../../clients'),
    realpath(__DIR__ . '/../../project/clients') ?: (__DIR__ . '/../../project/clients'),
    realpath(__DIR__ . '/../../../project/clients') ?: (__DIR__ . '/../../../project/clients'),
    realpath(__DIR__ . '/../../' . $tsClientFilePath) ?: (__DIR__ . '/../../' . $tsClientFilePath)
]));

$clientClassName = null;
$loadedFile = null;

$preferredNames = [
    "{$entityPascal}Client.php",
    'ApiClient.php'
];

foreach ($preferredNames as $targetFileName) {
    foreach ($searchDirs as $dir) {
        $candidate = rtrim($dir, '/\\') . DIRECTORY_SEPARATOR . $targetFileName;
        if (is_file($candidate)) {
            require_once $candidate;
            $expectedClass = basename($candidate, '.php');
            if (class_exists($expectedClass)) {
                $clientClassName = $expectedClass;
                $loadedFile = realpath($candidate) ?: $candidate;
                break 2;
            }
            if (class_exists('ApiClient')) {
                $clientClassName = 'ApiClient';
                $loadedFile = realpath($candidate) ?: $candidate;
                break 2;
            }
        }
    }
}

if (!$clientClassName) {
    foreach ($searchDirs as $dir) {
        if (!is_dir($dir)) {
            continue;
        }
        $files = glob(rtrim($dir, '/\\') . DIRECTORY_SEPARATOR . '*Client.php') ?: [];
        foreach ($files as $candidate) {
            if (is_file($candidate)) {
                require_once $candidate;
                $possibleClass = basename($candidate, '.php');
                if (class_exists($possibleClass)) {
                    $clientClassName = $possibleClass;
                    $loadedFile = realpath($candidate) ?: $candidate;
                    break 2;
                }
            }
        }
    }
}

if (!$clientClassName) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => "No se encontró ninguna clase *Client para la tabla '{$tableName}'.",
        'searchedDirs' => array_values($searchDirs)
    ]);
    exit();
}

$intermediaryToken    = (string)($payload['intermediaryToken'] ?? 'TU_TOKEN_INTERMEDIARIO_SECRETO');
$endpointIntermediary = (string)($payload['intermediaryEndpoint'] ?? 'http://localhost/myflow/public/controllers/consumo.php');

$apiClient = new $clientClassName($endpointIntermediary, $intermediaryToken, $primaryKey);

$baseProjectDir = realpath(__DIR__ . "/../..") ?: (__DIR__ . "/../..");
$outputDir = rtrim($baseProjectDir, '/\\');
if ($tsClientFilePath !== '') {
    $outputDir .= DIRECTORY_SEPARATOR . str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $tsClientFilePath);
}

$clientRequirePath = "../clients/{$clientClassName}.php";

$methods = ['getAll', 'getById', 'create', 'update', 'delete'];
$results = [];

foreach ($methods as $targetMethod) {
    $defaultFileName = 'consume_' . $tableName . '_' . $targetMethod . '.php';
    $outputPath = $outputDir . DIRECTORY_SEPARATOR . $defaultFileName;

    $consumerRequest = [
        'host' => $host,
        'db' => $db,
        'pass' => $pass,
        'port' => $port,
        'action' => 'generate_consumer',
        'endpointUrl' => $targetServiceEndpoint,
        'targetServiceToken' => $targetServiceTokenVal,
        'targetMethod' => $targetMethod,
        'tableName' => $tableName,
        'outputPath' => $outputPath,
        'clientClassName' => $clientClassName,
        'clientFile' => $loadedFile,
        'clientRequirePath' => $clientRequirePath
    ];

    $response = $apiClient->create($consumerRequest);
    $results[] = [
        'method' => $targetMethod,
        'fileName' => $defaultFileName,
        'outputPath' => $outputPath,
        'response' => $response
    ];
}

echo json_encode([
    'success' => true,
    'message' => "Consumidores procesados para la tabla '{$tableName}'.",
    'clientUsed' => $clientClassName,
    'clientFile' => $loadedFile,
    'results' => $results
]);
exit();
