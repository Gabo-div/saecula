import Link from 'next/link'
import { SUPPORT_EMAIL } from '@/lib/paths'

type Block = string | string[]
interface Policy {
  title: string
  updated: string
  other: { href: string; name: string }
  sections: { title?: string; blocks: Block[] }[]
  erase: string
  write: string
}

// Whoever changes what the app keeps or who receives it has to change this too.
const POLICIES: Record<'es' | 'en', Policy> = {
  es: {
    title: 'Política de privacidad',
    updated: 'Última actualización: 25 de diciembre de 2026',
    other: { href: '/privacy', name: 'Read it in English' },
    sections: [
      {
        blocks: [
          'Esta política explica qué datos guarda Saecula, en la app y en esta web, para qué los usa y cómo puedes borrarlos. No mostramos anuncios, no vendemos tus datos y no usamos herramientas de seguimiento.',
          `El responsable de tus datos es Saecula. Para cualquier duda o petición sobre ellos, escribe a ${SUPPORT_EMAIL}.`,
        ],
      },
      {
        title: 'Qué datos guardamos',
        blocks: [
          [
            'Tu cuenta: el email y la contraseña, que guardamos cifrada de forma que nadie puede leerla. Si entras con Google, recibimos de Google tu email y un identificador de tu cuenta. Google también envía tu nombre y tu foto, que no guardamos. No recibimos tu contraseña de Google.',
            'Lo que haces con la app: los versículos y párrafos que guardas, tus marcas y tus notas, los días en que has leído o rezado, y tus preferencias de idioma, letra y colores.',
            'Tus conversaciones con Ignis: las preguntas, las respuestas y cuántas preguntas haces cada día.',
            'Los comentarios que nos envías, con la versión de la app desde la que escribes. Si reportas una respuesta de Ignis, también esa respuesta y tu pregunta.',
            'El identificador de tu teléfono para los avisos, solo si los activas.',
            'Tus claves de API, si creas alguna, y cuántas veces se usan.',
            'Registros técnicos del servidor: la dirección IP, la hora y la página o función pedida. Sirven para arreglar fallos y frenar abusos.',
          ],
          'No pedimos tu nombre, tu ubicación, tus contactos ni tus fotos.',
        ],
      },
      {
        title: 'Tus datos pueden revelar tu fe',
        blocks: [
          'Lo que guardas, rezas o preguntas puede decir algo de tus creencias religiosas, y la ley protege esos datos de forma especial. Los usamos solo para que la app funcione, con el consentimiento que das al crear la cuenta. Puedes retirarlo cuando quieras eliminando la cuenta.',
        ],
      },
      {
        title: 'Para qué los usamos',
        blocks: [
          [
            'Para darte el servicio: abrir tu sesión, mostrar tus notas y tu racha en todos tus dispositivos y responder a tus preguntas.',
            'Para escribirte cuando hace falta: el código para confirmar tu email o cambiar la contraseña.',
            'Para mantener la app segura y arreglar sus fallos.',
          ],
          'No hacemos perfiles ni tomamos decisiones automáticas sobre ti.',
        ],
      },
      {
        title: 'Quién más los recibe',
        blocks: [
          'Trabajamos con estas empresas, que reciben solo lo necesario para su parte:',
          [
            'Google: responde a tus preguntas con su modelo Gemini, que recibe la conversación pero no tu nombre ni tu email. También comprueba tu cuenta si entras con Google, y entrega los avisos en Android.',
            'Resend: envía los emails con los códigos.',
            'Expo: hace llegar los avisos a tu teléfono.',
            'Cloudflare: sirve las imágenes, y para eso ve tu dirección IP.',
            'La empresa donde está alojado nuestro servidor.',
          ],
          'Algunas de estas empresas están en Estados Unidos y tratan los datos con las garantías que exige la ley europea. No escribas en tus preguntas a Ignis datos que no quieras compartir, como nombres de otras personas o detalles de tu salud.',
          'Si la app falla en Android, Google Play nos enseña un informe técnico del fallo, sin tu nombre ni tu email. Puedes desactivarlo en los ajustes de tu teléfono.',
          'Fuera de esto, solo entregaríamos datos si nos obliga la ley.',
        ],
      },
      {
        title: 'Cuánto tiempo los guardamos',
        blocks: [
          'Mientras tengas la cuenta. Puedes borrar en cualquier momento una nota, una conversación o una clave. Si eliminas la cuenta, se borra al momento todo lo que hay en ella. Los registros técnicos y las copias de seguridad se borran en un máximo de 30 días.',
        ],
      },
      {
        title: 'Lo que se queda en tu dispositivo',
        blocks: [
          'La app y la web guardan en tu dispositivo tu sesión, tus preferencias y algunos textos para que se abran antes. La web no usa cookies propias. Si usas el botón de Google para entrar, Google puede poner las suyas.',
        ],
      },
      {
        title: 'Tus derechos',
        blocks: [
          `Puedes pedirnos una copia de tus datos, corregirlos, borrarlos, oponerte a que los usemos o llevártelos a otro servicio. Escribe a ${SUPPORT_EMAIL} desde el email de tu cuenta y te responderemos en un máximo de 30 días. Si crees que no lo hacemos bien, puedes reclamar ante la autoridad de protección de datos de tu país.`,
        ],
      },
      {
        title: 'Menores',
        blocks: [
          'Para crear una cuenta debes tener al menos 14 años, o la edad que pida tu país para dar tu consentimiento. Si sabes de un menor que tiene una cuenta sin permiso, escríbenos y la borraremos.',
        ],
      },
      {
        title: 'Cambios',
        blocks: ['Si cambiamos esta política, publicaremos aquí la nueva versión con su fecha. Si el cambio es importante, te avisaremos en la app antes de que se aplique.'],
      },
    ],
    erase: 'Eliminar mi cuenta',
    write: 'Escríbenos',
  },
  en: {
    title: 'Privacy policy',
    updated: 'Last updated: 25 December 2026',
    other: { href: '/privacidad', name: 'Leer en español' },
    sections: [
      {
        blocks: [
          'This policy explains what data Saecula keeps, in the app and on this website, what it is used for and how you can delete it. We show no ads, we do not sell your data and we use no tracking tools.',
          `Saecula is responsible for your data. For any question or request about it, write to ${SUPPORT_EMAIL}.`,
        ],
      },
      {
        title: 'What data we keep',
        blocks: [
          [
            'Your account: the email and the password, which we store encrypted in a way that nobody can read. If you sign in with Google, we get your email and an identifier of your account from Google. Google also sends your name and your photo, which we do not keep. We do not get your Google password.',
            'What you do with the app: the verses and paragraphs you save, your highlights and notes, the days on which you have read or prayed, and your choices of language, letter size and colors.',
            'Your conversations with Ignis: the questions, the answers and how many questions you ask each day.',
            'The comments you send us, with the version of the app you write from. If you report an answer of Ignis, also that answer and your question.',
            'The identifier of your phone for notifications, only if you turn them on.',
            'Your API keys, if you create any, and how many times they are used.',
            'Technical records of the server: the IP address, the time and the page or function asked for. They help us fix errors and stop abuse.',
          ],
          'We do not ask for your name, your location, your contacts or your photos.',
        ],
      },
      {
        title: 'Your data can reveal your faith',
        blocks: [
          'What you save, pray or ask can say something about your religious beliefs, and the law gives that data special protection. We use it only to make the app work, with the consent you give when you create the account. You can withdraw it at any time by deleting the account.',
        ],
      },
      {
        title: 'What we use it for',
        blocks: [
          [
            'To give you the service: sign you in, show your notes and your streak on all your devices and answer your questions.',
            'To write to you when it is needed: the code to confirm your email or change your password.',
            'To keep the app safe and fix its errors.',
          ],
          'We build no profiles and make no automated decisions about you.',
        ],
      },
      {
        title: 'Who else receives it',
        blocks: [
          'We work with these companies, which receive only what their part needs:',
          [
            'Google: answers your questions with its Gemini model, which receives the conversation but not your name or your email. It also checks your account if you sign in with Google, and delivers the notifications on Android.',
            'Resend: sends the emails with the codes.',
            'Expo: takes the notifications to your phone.',
            'Cloudflare: serves the pictures, and sees your IP address to do it.',
            'The company that hosts our server.',
          ],
          'Some of these companies are in the United States and handle the data with the safeguards European law requires. Do not write in your questions to Ignis data you do not want to share, such as names of other people or details of your health.',
          'If the app crashes on Android, Google Play shows us a technical report of the error, without your name or your email. You can turn this off in the settings of your phone.',
          'Apart from this, we would hand over data only if the law forces us to.',
        ],
      },
      {
        title: 'How long we keep it',
        blocks: [
          'While you have the account. You can delete a note, a conversation or a key at any time. If you delete the account, everything in it is deleted at once. Technical records and backup copies are deleted within 30 days.',
        ],
      },
      {
        title: 'What stays on your device',
        blocks: [
          'The app and the website keep your session, your choices and some texts on your device, so that they open sooner. The website uses no cookies of its own. If you use the Google button to sign in, Google may set its own.',
        ],
      },
      {
        title: 'Your rights',
        blocks: [
          `You can ask us for a copy of your data, correct it, delete it, object to how we use it or take it to another service. Write to ${SUPPORT_EMAIL} from the email of your account and we will answer within 30 days. If you think we are not doing it right, you can complain to the data protection authority of your country.`,
        ],
      },
      {
        title: 'Children',
        blocks: [
          'To create an account you must be at least 14 years old, or the age your country asks for to give your consent. If you know of a child who has an account without permission, write to us and we will delete it.',
        ],
      },
      {
        title: 'Changes',
        blocks: ['If we change this policy, we will publish the new version here with its date. If the change is important, we will tell you in the app before it applies.'],
      },
    ],
    erase: 'Delete my account',
    write: 'Write to us',
  },
}

export default function Privacy({ lang }: { lang: 'es' | 'en' }) {
  const { title, updated, other, sections, erase, write } = POLICIES[lang]
  return (
    <div className="open-page" lang={lang}>
      <header className="site">
        <Link className="name" href="/">
          Saecula
        </Link>
        <Link href={other.href} hrefLang={lang === 'es' ? 'en' : 'es'}>
          {other.name}
        </Link>
      </header>
      <main className="document">
        <h1>{title}</h1>
        <p className="quiet">{updated}</p>
        {sections.map((s, i) => (
          <section key={i}>
            {s.title && <h2>{s.title}</h2>}
            {s.blocks.map((b, n) =>
              typeof b === 'string' ? (
                <p key={n}>{b}</p>
              ) : (
                <ul key={n}>
                  {b.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ),
            )}
          </section>
        ))}
        <p className="row">
          <Link className="pill" href="/eliminar-cuenta">
            {erase}
          </Link>
          <a className="pill" href={`mailto:${SUPPORT_EMAIL}`}>
            {write}
          </a>
        </p>
      </main>
    </div>
  )
}
