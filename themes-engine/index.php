<?php

class ThemesEnginePlugin extends \RainLoop\Plugins\AbstractPlugin
{
	const
		NAME        = 'Themes engine',
		VERSION     = '0.1.0', // x-release-please-version
		AUTHOR      = 'non7top',
		URL         = 'https://github.com/non7top/snappymail-themes-engine',
		LICENSE     = 'Apache-2.0',
		REQUIRED    = '2.36.0',
		CATEGORY    = 'General',
		DESCRIPTION = 'Layout buttons in the account menu, plus the options, marks and date grouping a theme asks for.';

	public function Init(): void
	{
		$this->addJs('themes-engine.js');
	}
}
