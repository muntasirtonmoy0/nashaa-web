<?php
header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: no-store, max-age=0");

$id = isset($_GET["id"]) ? trim($_GET["id"]) : "";
if (!preg_match('/^\d{17,20}$/', $id)) {
    http_response_code(400);
    echo json_encode(["error" => "Invalid Discord Snowflake ID"]);
    exit;
}

// Put your Discord application bot token here (the bot does not need to be in your server)
$botToken = "YOUR_DISCORD_BOT_TOKEN_HERE";

$user = null;

if (!empty($botToken) && $botToken !== "YOUR_DISCORD_BOT_TOKEN_HERE") {
    $ch = curl_init("https://discord.com/api/v10/users/" . urlencode($id));
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "Authorization: Bot " . $botToken,
        "User-Agent: NashaCommunityBot (https://snllc.info, 1.0)"
    ]);
    $raw = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($code === 200 && $raw) {
        $user = json_decode($raw, true);
    }
}

if (!$user || !isset($user["id"])) {
    $fallbackRaw = @file_get_contents("https://japi.rest/discord/v1/user/" . urlencode($id));
    if ($fallbackRaw) {
        $decoded = json_decode($fallbackRaw, true);
        $user = isset($decoded["data"]) ? $decoded["data"] : $decoded;
    }
}

if (!$user || !isset($user["id"])) {
    http_response_code(404);
    echo json_encode(["error" => "Discord user not found"]);
    exit;
}

$avatarHash = isset($user["avatar"]) ? $user["avatar"] : null;
$isAnimated = $avatarHash && strpos($avatarHash, "a_") === 0;
$avatarExt = $isAnimated ? "gif" : "png";
$avatarUrl = $avatarHash
    ? "https://cdn.discordapp.com/avatars/{$user["id"]}/{$avatarHash}.{$avatarExt}?size=256&passthrough=true"
    : "https://cdn.discordapp.com/embed/avatars/" . ((int)((intval($user["id"]) >> 22) % 6)) . ".png";

$decoAsset = null;
if (isset($user["avatar_decoration_data"]["asset"])) {
    $decoAsset = $user["avatar_decoration_data"]["asset"];
} elseif (isset($user["avatar_decoration"]) && is_string($user["avatar_decoration"])) {
    $decoAsset = $user["avatar_decoration"];
}

$decorationUrl = $decoAsset
    ? "https://cdn.discordapp.com/avatar-decoration-presets/{$decoAsset}.png?size=256&passthrough=true"
    : null;

echo json_encode([
    "id" => $user["id"],
    "username" => isset($user["username"]) ? $user["username"] : "",
    "globalName" => isset($user["global_name"]) && $user["global_name"] ? $user["global_name"] : (isset($user["username"]) ? $user["username"] : ""),
    "avatarUrl" => $avatarUrl,
    "decorationUrl" => $decorationUrl
]);
