<?php
declare(strict_types=1);

/** Twig escapes this value as an HTML attribute after resolving the current context. */
final class PluginStampHeader implements Stringable
{
    public function __construct(private bool $anonymous) {}

    public function __toString(): string
    {
        $config = PluginStampConfig::read();
        $entityName = '';
        $username = '';
        if (!$this->anonymous && Session::getLoginUserID()) {
            $entity = new Entity();
            if ($entity->getFromDB(Session::getActiveEntity())) {
                $entityName = (string) $entity->fields['completename'];
            }
            $username = (string) ($_SESSION['glpiname'] ?? '');
        }
        $config['text'] = PluginStampConfig::text($config, $entityName, $username);
        unset($config['custom_text']);
        return json_encode($config, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
    }
}
