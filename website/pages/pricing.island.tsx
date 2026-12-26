import { check, clean } from '../content/pricing.mjs'
import Banner from '../components/Banner'
import Questions from '../components/Questions'
import CopyCommand from '../components/site/CopyCommand' with { island: 'load' }
import { CheckIcon } from '../components/site/icons'

const { runs, pack, monthly, yearly } = clean
const ends = new Date(check.until).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
const saved = monthly.price * 12 - yearly.price

const Buy = ({ link, children }: { link: string | null; children: React.ReactNode }) =>
  link ? <a href={link} className="button">{children}</a> : <p className="button soon">Opens soon</p>

const Points = ({ items }: { items: string[] }) => (
  <ul className="mt-6 space-y-3 border-t border-line pt-6">
    {items.map((item) => (
      <li key={item} className="flex gap-3"><span className="mt-0.5 shrink-0"><CheckIcon /></span>{item}</li>
    ))}
  </ul>
)

const questions: [string, string][] = [
  ['Three runs or a plan?', 'For one app, three runs are enough: one for the big clean and two for later. A plan is for people with several apps, or with an app that changes every week.'],
  ['What do I need for a Deep Clean?', 'A coding agent such as Claude Code, Codex or Cursor, your project on your computer, Node 20 or newer, and Chrome for the pictures. The work uses your agent’s tokens, and a whole app takes many more of them than one screen. My test app, a web app with 13 screens, took just under an hour with Claude Code on Opus 5.5. On a plan, that counts toward your limits. Paid by the token, it would have been about $33.'],
  ['What if I like none of the three looks?', 'Ask for three others. A run counts when you pick a look, not before.'],
  ['And if it stops halfway?', 'Go on where it stopped, for 30 days. That does not use another run.'],
  ['Does my code leave my computer?', 'Not to us. Our server gets your key and a run number, and sends back the instructions. Your agent reads your code under its own terms, as it always does.'],
  ['Which apps does it work on?', 'Websites and web apps, and phone apps. My finished test is a web app. I have not finished one on a phone app yet. For a phone app you need the simulator or emulator on your computer.'],
  ['How do I stop a plan?', 'In your account at Polar, the shop that sells it for us. The plan then works until the end of the time you paid for, and you can still finish a run you started.'],
  ['How do I book the hour?', 'Pay on GitHub Sponsors, you need a GitHub account for that. The next page and the email from GitHub have the link to my calendar. Book at least a day ahead, so I can look at your app before we talk.'],
]

export default function Pricing() {
  return (
    <>
      <Banner title="The skill is free." lead="Two things cost money: a run over your whole app, and an hour of my time." className="pb-28 sm:pb-32" />
      <div className="wrap -mt-28 sm:-mt-32">
        <div className="offers grid gap-6 lg:grid-cols-3">
          <section id="skill" className="offer">
            <h2 className="text-xl font-bold">The skill</h2>
            <p className="price">$0</p>
            <p className="mt-3 text-muted">Free, with an MIT license</p>
            <p className="mt-5">It reviews and treats the screens you name, in the coding agent you already use.</p>
            <div className="mt-6">
              <CopyCommand text="npx unslop-anything" />
              <p className="mt-3 text-sm text-muted">Adds the skill to the agents on your computer.</p>
            </div>
            <Points items={['The scanner, the four styles, the hook and the GitHub action', 'Nobody asks for your email', 'What is free today stays free']} />
          </section>

          <section id="deep-clean" className="offer">
            <h2 className="text-xl font-bold">Deep Clean, three runs</h2>
            <p className="price">${pack.price}</p>
            <p className="mt-3 text-muted">You pay once</p>
            <p className="mt-5">Your whole app in one run instead of a screen or two. Your own coding agent does the work, on your computer.</p>
            <div className="mt-6">
              <Buy link={pack.buy}>Buy {runs} runs</Buy>
              <p className="mt-3 text-sm text-muted">Use them when you like. They don’t expire.</p>
            </div>
            <Points
              items={[
                'Three looks of your main screen first. You pick one, then it starts',
                'Every screen, with what people see while it loads, when it is empty, when it fails and when they are offline',
                'A check that every link, field, button and page is still there',
                'A report with before and after pictures of every screen',
              ]}
            />
          </section>

          <section id="plan" className="offer group">
            <h2 className="text-xl font-bold">Deep Clean, no limit</h2>
            <div className="price">
              <p className="group-has-[#yearly:checked]:hidden">${monthly.price} <span className="per">a month</span></p>
              <p className="hidden group-has-[#yearly:checked]:block">${yearly.price} <span className="per">a year</span></p>
            </div>
            <fieldset data-agent="skip" className="period mt-3">
              <legend className="sr-only">How you pay</legend>
              <label><input type="radio" name="period" id="monthly" value="monthly" defaultChecked className="sr-only" />Monthly</label>
              <label><input type="radio" name="period" id="yearly" value="yearly" className="sr-only" />Yearly</label>
            </fieldset>
            <p className="mt-5">The same Deep Clean, as often as you like and in all of your projects.</p>
            <div className="mt-6">
              <div className="group-has-[#yearly:checked]:hidden">
                <Buy link={monthly.buy}>Start for ${monthly.price} a month</Buy>
                <p className="mt-3 text-sm text-muted">Stop any time. It works until the month is over.</p>
              </div>
              <div className="hidden group-has-[#yearly:checked]:block">
                <Buy link={yearly.buy}>Start for ${yearly.price} a year</Buy>
                <p className="mt-3 text-sm text-muted">${saved} less than twelve single months.</p>
              </div>
            </div>
            <Points items={['Everything in the three runs', 'As many runs and projects as you like', 'Run it again after every release', 'For one person. In a team, everyone needs their own']} />
          </section>
        </div>

        <section id="check" className="offer mt-6 gap-x-16 gap-y-8 lg:grid-cols-2">
          <div>
            <h2 className="text-xl font-bold">I look at your app</h2>
            <p className="price">
              <span className="sr-only">Launch price: </span>${check.now} <s className="text-2xl font-bold text-muted"><span className="sr-only">Later: </span>${check.later}</s>
            </p>
            <p className="mt-3 text-muted">Launch price until {ends}</p>
            <div className="mt-6 max-w-sm">
              <a href={check.buy} className="button">Book an hour</a>
              <p className="mt-3 text-sm text-muted">You pay on GitHub, then you pick a time for the call.</p>
            </div>
          </div>
          <div>
            <p>I’m Erkam, I made this. I spend an hour on your website, web app or phone app.</p>
            <Points
              items={[
                'Half an hour alone with your app, then half an hour on a call with you',
                'A short list in writing: what looks AI\u2011made, what slows people down, what to fix first',
                'The call is in English or Turkish, on a Monday or Wednesday between 16:00 and 18:00 UTC',
              ]}
            />
          </div>
        </section>
      </div>
      <section className="wrap section grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <h2 className="title">Before you pay.</h2>
        <Questions items={questions} />
      </section>
    </>
  )
}
