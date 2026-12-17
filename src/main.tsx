import { render } from 'preact'
import '@fontsource/atkinson-hyperlegible/400.css'
import '@fontsource/atkinson-hyperlegible/700.css'
import '@fontsource/opendyslexic/400.css'
import '@fontsource/opendyslexic/700.css'
import './ui/theme.css'
import { App } from './ui/app'

// U5-4: a reload starts at the top of the page, as every new question does (Question.tsx), never at the old position.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'

render(<App />, document.getElementById('app')!)
