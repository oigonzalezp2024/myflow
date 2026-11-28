<?php
declare(strict_types=1);

header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, GET, PUT, DELETE, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization");
header("Content-Type: application/json; charset=utf-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

/**
 * ==========================================
 * 1. SEGURIDAD: TOKEN DE ACCESO AL INTERMEDIARIO
 * ==========================================
 */
$expectedIntermediaryToken = 'TU_TOKEN_INTERMEDIARIO_SECRETO';

$headers = getallheaders();
$authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
$clientToken = '';

if (preg_match('/Bearer\s(\S+)/', $authHeader, $matches)) {
    $clientToken = $matches[1];
}

if (!hash_equals($expectedIntermediaryToken, $clientToken)) {
    http_response_code(401);
    echo json_encode([
        'success' => false,
        'message' => 'No autorizado. Token de acceso al intermediario inválido o ausente.'
    ]);
    exit();
}

/**
 * ==========================================
 * 2. PROCESAMIENTO DE LA SOLICITUD
 * ==========================================
 */
$input = file_get_contents('php://input');
$data = json_decode($input, true);
$action = $data['action'] ?? 'generate_consumer';

$rawClientPath = trim((string)($data['clientRequirePath'] ?? $data['api_path'] ?? 'clients/ApiClient.php'));
$rawClientPath = preg_replace('#^(\.\./)+#', '', ltrim($rawClientPath, '/\\'));
if (!str_starts_with($rawClientPath, 'clients/') && !str_contains($rawClientPath, '/')) {
    $rawClientPath = 'clients/' . $rawClientPath;
}

$inferredClass = preg_replace('/[^a-zA-Z0-9_]/', '', pathinfo($rawClientPath, PATHINFO_FILENAME));
$clientClassName = preg_replace('/[^a-zA-Z0-9_]/', '', (string)($data['clientClassName'] ?? ''));
if ($clientClassName === '') {
    $clientClassName = $inferredClass !== '' ? $inferredClass : 'ApiClient';
}

$requireStatement = "require_once __DIR__ . '/../{$rawClientPath}';";

// Configuración de conexión a la base de datos
$host     = $data['host'] ?? '127.0.0.1';
$db       = $data['db'] ?? 'myflow';
$user     = $data['user'] ?? 'root';
$pass     = $data['pass'] ?? '';
$port     = $data['port'] ?? '3306';
$charset  = $data['charset'] ?? 'utf8mb4';

if ($action === 'generate_consumer') {
    $endpointUrl = $data['endpointUrl'] ?? 'http://localhost/api/MiApi.php';

    // Token que usará el script generado para comunicarse con el servicio final
    $targetServiceToken = $data['targetServiceToken'] ?? 'aqui_tu_token_para_el_servicio_final';

    $targetMethod = $data['targetMethod'] ?? 'getAll';
    $tableName = preg_replace('/[^a-zA-Z0-9_]/', '', (string)($data['tableName'] ?? 'users'));

    $defaultFileName = 'consume_' . $tableName . '.php';
    $outputPath = $data['outputPath'] ?? __DIR__ . '/' . $defaultFileName;

    $primaryKey = 'id';
    $tableColumns = [];

    try {
        $dsn = "mysql:host=$host;port=$port;dbname=$db;charset=$charset";
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);

        // Obtener la estructura de columnas de la tabla de forma dinámica
        $stmtCols = $pdo->prepare("SHOW COLUMNS FROM `{$tableName}`");
        $stmtCols->execute();
        $columns = $stmtCols->fetchAll();

        foreach ($columns as $col) {
            $fieldName = $col['Field'];
            $isPrimaryKey = ($col['Key'] === 'PRI');

            if ($isPrimaryKey) {
                $primaryKey = $fieldName;
            }

            $tableColumns[] = $fieldName;
        }
    } catch (\PDOException $e) {
        http_response_code(500);
        echo json_encode([
            'success' => false,
            'message' => 'Error al conectar o consultar la estructura de la base de datos: ' . $e->getMessage()
        ]);
        exit();
    }

    $escapedEndpoint = addslashes((string)$endpointUrl);
    $escapedToken = addslashes((string)$targetServiceToken);
    $escapedPrimaryKey = addslashes((string)$primaryKey);

    $buildHeaderAndClient = static function () use ($requireStatement, $escapedEndpoint, $escapedToken, $escapedPrimaryKey, $clientClassName): string {
        $code  = "<?php\n";
        $code .= "declare(strict_types=1);\n\n";
        $code .= "header('Content-Type: application/json; charset=utf-8');\n\n";
        $code .= "{$requireStatement}\n\n";
        $code .= "// 1. Configuración de conexión y credenciales\n";
        $code .= "\$baseUrl = '{$escapedEndpoint}';\n";
        $code .= "\$token = '{$escapedToken}';\n";
        $code .= "\$primaryKey = '{$escapedPrimaryKey}';\n\n";
        $code .= "\$api = new {$clientClassName}(\$baseUrl, \$token, \$primaryKey);\n\n";
        return $code;
    };

    $consumerCode = $buildHeaderAndClient();
    $consumerCode .= "// 2. Capturar datos entrantes (Soporta JSON o FormData / x-www-form-urlencoded)\n";
    $consumerCode .= "\$inputData = json_decode(file_get_contents('php://input'), true);\n";
    $consumerCode .= "\$requestData = !empty(\$inputData) ? \$inputData : \$_POST;\n\n";

    if ($targetMethod !== 'delete' && $targetMethod !== 'getAll' && $targetMethod !== 'getById') {
        $consumerCode .= "if (empty(\$requestData)) {\n";
        $consumerCode .= "    http_response_code(400);\n";
        $consumerCode .= "    echo json_encode(['success' => false, 'message' => 'No se recibieron datos en la solicitud.']);\n";
        $consumerCode .= "    exit();\n";
        $consumerCode .= "}\n\n";
        $consumerCode .= "// 3. Mapeo y filtrado de columnas permitidas en la tabla `{$tableName}`\n";
        $consumerCode .= "\$allowedColumns = " . var_export($tableColumns, true) . ";\n";
        $consumerCode .= "\$payload = [];\n\n";
        $consumerCode .= "foreach (\$allowedColumns as \$col) {\n";
        $consumerCode .= "    if (\$col === \$primaryKey) continue; // La PK generalmente se autoincrementa\n";
        $consumerCode .= "    if (isset(\$requestData[\$col])) {\n";
        $consumerCode .= "        \$payload[\$col] = \$requestData[\$col];\n";
        $consumerCode .= "    }\n";
        $consumerCode .= "}\n\n";
    }

    if ($targetMethod === 'create') {
        $consumerCode .= "// 4. Ejecución de creación hacia el API final\n";
        $consumerCode .= "try {\n";
        $consumerCode .= "    \$response = \$api->create(\$payload);\n";
        $consumerCode .= "    http_response_code(200);\n";
        $consumerCode .= "    echo json_encode(['success' => true, 'data' => \$response]);\n";
        $consumerCode .= "} catch (\\Exception \$e) {\n";
        $consumerCode .= "    http_response_code(500);\n";
        $consumerCode .= "    echo json_encode(['success' => false, 'message' => \$e->getMessage()]);\n";
        $consumerCode .= "}\n\n";
    } elseif ($targetMethod === 'update') {
        $consumerCode .= "\$id = \$requestData[\$primaryKey] ?? null;\n";
        $consumerCode .= "if (!\$id) {\n";
        $consumerCode .= "    http_response_code(400);\n";
        $consumerCode .= "    echo json_encode(['success' => false, 'message' => 'Falta el identificador primario para actualizar.']);\n";
        $consumerCode .= "    exit();\n";
        $consumerCode .= "}\n";
        $consumerCode .= "try {\n";
        $consumerCode .= "    \$response = \$api->update(\$id, \$payload);\n";
        $consumerCode .= "    http_response_code(200);\n";
        $consumerCode .= "    echo json_encode(['success' => true, 'data' => \$response]);\n";
        $consumerCode .= "} catch (\\Exception \$e) {\n";
        $consumerCode .= "    http_response_code(500);\n";
        $consumerCode .= "    echo json_encode(['success' => false, 'message' => \$e->getMessage()]);\n";
        $consumerCode .= "}\n\n";
    } elseif ($targetMethod === 'delete') {
        $consumerCode .= "\$id = \$requestData[\$primaryKey] ?? \$_GET[\$primaryKey] ?? null;\n";
        $consumerCode .= "if (!\$id) {\n";
        $consumerCode .= "    http_response_code(400);\n";
        $consumerCode .= "    echo json_encode(['success' => false, 'message' => 'Falta el identificador primario para eliminar.']);\n";
        $consumerCode .= "    exit();\n";
        $consumerCode .= "}\n";
        $consumerCode .= "try {\n";
        $consumerCode .= "    \$response = \$api->delete(\$id);\n";
        $consumerCode .= "    http_response_code(200);\n";
        $consumerCode .= "    echo json_encode(['success' => true, 'data' => \$response]);\n";
        $consumerCode .= "} catch (\\Exception \$e) {\n";
        $consumerCode .= "    http_response_code(500);\n";
        $consumerCode .= "    echo json_encode(['success' => false, 'message' => \$e->getMessage()]);\n";
        $consumerCode .= "}\n\n";
    } elseif ($targetMethod === 'getAll') {
        $consumerCode  = $buildHeaderAndClient();
        $consumerCode .= "\$response = \$api->getAll();\n";
        $consumerCode .= "echo json_encode(['success' => true, 'data' => \$response]);\n\n";
    } elseif ($targetMethod === 'getById') {
        $consumerCode  = $buildHeaderAndClient();
        $consumerCode .= "// 2. Capturar datos entrantes (Soporta JSON o FormData / x-www-form-urlencoded)\n";
        $consumerCode .= "\$inputData = json_decode(file_get_contents('php://input'), true);\n";
        $consumerCode .= "\$requestData = !empty(\$inputData) ? \$inputData : \$_GET;\n\n";
        $consumerCode .= "if (empty(\$requestData)) {\n";
        $consumerCode .= "    http_response_code(400);\n";
        $consumerCode .= "    echo json_encode(['success' => false, 'message' => 'No se recibieron datos en la solicitud.']);\n";
        $consumerCode .= "    exit();\n";
        $consumerCode .= "}\n\n";
        $consumerCode .= "// 3. Mapeo y filtrado de columnas permitidas en la tabla `{$tableName}`\n";
        $consumerCode .= "\$allowedColumns = " . var_export($tableColumns, true) . ";\n";
        $consumerCode .= "\$payload = [];\n\n";
        $consumerCode .= "foreach (\$allowedColumns as \$col) {\n";
        $consumerCode .= "    if (isset(\$requestData[\$col])) {\n";
        $consumerCode .= "        \$payload[\$col] = \$requestData[\$col];\n";
        $consumerCode .= "    }\n";
        $consumerCode .= "}\n\n";
        $consumerCode .= "\$response = \$api->getById(\$payload[\$primaryKey] ?? null);\n";
        $consumerCode .= "echo json_encode(['success' => true, 'data' => \$response]);\n\n";
    } else {
        $consumerCode .= "\$response = \$api->getAll();\n";
        $consumerCode .= "echo json_encode(['success' => true, 'data' => \$response]);\n\n";
    }

    $consumerCode .= "exit;\n";

    if (is_dir($outputPath)) {
        $outputPath = rtrim($outputPath, '/\\') . '/' . $defaultFileName;
    }

    $targetDir = dirname($outputPath);
    if (!is_dir($targetDir) && !mkdir($targetDir, 0755, true)) {
        http_response_code(500);
        echo json_encode([
            'success' => false,
            'message' => 'No se pudo crear el directorio destino: ' . $targetDir
        ]);
        exit();
    }

    $fileSaved = file_put_contents($outputPath, $consumerCode);

    if ($fileSaved === false) {
        http_response_code(500);
        echo json_encode([
            'success' => false,
            'message' => 'No se pudo guardar el archivo en la ruta especificada: ' . $outputPath
        ]);
        exit();
    }

    echo json_encode([
        'success' => true,
        'message' => 'Servicio intermediario ejecutado con éxito. Archivo de consumo generado.',
        'savedPath' => $outputPath,
        'clientClassName' => $clientClassName,
        'detectedPrimaryKey' => $primaryKey,
        'detectedColumns' => $tableColumns,
        'generatedCode' => $consumerCode
    ]);
    exit();
}
