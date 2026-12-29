-- Las 365 frases del Abuelo Juan: una por día durante un año, sin repetir para cada persona.
create temp table viejas on commit drop as select id from aj.frases where id <= 12;
insert into aj.frases (texto)
select btrim(l) from regexp_split_to_table($t$Hoy llegaste cansado y aun así llegaste. Eso cuenta.
Si el día vino torcido, siéntate. Aquí nadie te apura.
Hay días que solo piden terminar. Con eso basta.
Lo que hoy te pesa no va a pesar igual toda la vida.
Llorar un rato también es descansar.
No tienes que explicar por qué estás cansado.
Un mal día cabe en una taza. Mañana se lava.
Hasta el Tungurahua se tapa de nubes, y sigue ahí.
Si hoy solo pudiste con la mitad, la otra mitad te espera sin enojarse.
Respira. Ya saliste de días que parecían peores.
A veces uno está bravo y en realidad tiene sueño.
Puedes estar triste y tener hambre a la vez. Empieza por comer algo.
El que carga mucho también tiene derecho a soltar la maleta.
No te trates hoy como no tratarías a un amigo.
Llueve fuerte en Ambato y a la hora ya hay sol. Aguanta un poquito.
Decir "no pude" también es hablar con valentía.
Hoy no hace falta que sonrías por educación.
Lo que salió mal hoy no te define. Te cansó, nada más.
Hay penas que no se arreglan, pero acompañadas pesan menos.
Si nadie te preguntó cómo estás, te lo pregunto yo: ¿cómo estás?
Una preocupación a la vez. Las demás que hagan fila.
Tu cuerpo te está pidiendo pausa. Hazle caso esta vez.
Has aguantado más de lo que la gente sabe.
La noche agranda los problemas. Míralos otra vez con luz.
Si tienes ganas de renunciar a todo, primero come y duerme. Después hablamos.
Pide ayuda antes de que te duela pedirla.
También se avanza los días en que solo resistes.
El silencio de esta taza es tuyo. Quédate lo que necesites.
Hoy perdona rápido, empezando por ti.
Las manos ocupadas en una taza caliente ya no pueden cargar otra cosa.
Este día también se acaba, y tú vas a seguir aquí.
Empieza con lo que tienes en la mesa.
Nadie nace sabiendo pasar el café. Se aprende quemando algunos.
Lo que da miedo empezar suele durar menos que el miedo.
Dale diez minutos a eso que vienes dejando. Solo diez.
La primera vez sale chueca. Así salen todas las primeras veces.
Volver a empezar no borra lo que ya aprendiste.
¿Qué harías hoy si nadie te estuviera mirando?
Las ganas a veces llegan después de empezar.
Empezar tarde es mejor que quedarse con la pregunta.
Da el paso chiquito. El grande se arma con varios de esos.
Si te equivocas, por lo menos ya sabes por dónde no es.
Uno se siente listo cuando ya lleva rato haciéndolo.
Tu idea necesita salir de la cabeza y tomar un poco de aire.
El camino a Baños también empieza saliendo de la casa.
Hoy puedes empezar mal. Mañana lo mejoras.
Cuéntale tu plan a una persona. Ya no estará solo en tu cabeza.
A los sueños también se les pone fecha.
Nadie se acuerda de tu primer tropiezo tanto como tú.
Hay semillas que tardan. Igual hay que sembrarlas.
Si te da nervios, es porque te importa.
Deja la perfección para después. Primero que exista.
Lo que dejaste a medias todavía te guarda el puesto.
Un cuaderno viejo sirve igual para una idea nueva.
Pregunta sin vergüenza. Así aprendió todo el mundo.
Hoy es un buen día para la primera línea, la primera llamada o el primer intento.
Te vas a sentir raro al principio. Es la señal de que es nuevo.
La puerta que miras hace meses quizá solo está juntada.
Hazlo con miedo, pero abrigado y bien desayunado.
Si no sabes por dónde empezar, empieza por ordenar la mesa.
Quien empieza de cero trae los bolsillos llenos de experiencia.
Mañana te vas a agradecer lo poquito que hagas hoy.
Escríbele. El mensaje no se va a mandar solo.
Quien te quiere bien te deja ser tú, incluso de mal genio.
El amor se nota en quien te guarda el último pan.
Si te hace dudar de lo que vales, ahí no es.
Hoy di "te quiero" sin esperar una ocasión especial.
Un corazón roto también tiene derecho a un buen café.
Extrañar es la forma que tiene el cariño de seguir hablando.
Hay amores que llegan callados y se quedan años.
Pregúntale cómo le fue y escucha la respuesta entera.
Querer también es aprenderse cómo toma el café la otra persona.
No ruegues por un lugar en la mesa de nadie.
Si ya pasó y todavía duele, no estás exagerando.
Pide perdón sin poner "pero" al final.
Estar solo un tiempo también es buena compañía.
El que te quiere de verdad se alegra cuando te va bien.
Tómale la mano. A veces eso dice más que el consejo.
Los celos hablan de miedo. Conversa del miedo.
Te mereces un cariño que no te tenga adivinando.
Se puede querer mucho a alguien y aun así irse.
Las peleas chiquitas se arreglan mejor con la barriga llena.
Ojalá alguien te mire hoy como tú miras el pan recién salido.
Quiere bonito, pero no te olvides de ti en el camino.
Lo que no se dice se va enfriando. Dilo mientras está caliente.
Invita a esa persona a un café. Lo peor que puede decir es que hoy no puede.
Después de años juntos, todavía quedan cosas por preguntar.
El amor también es lavar los platos sin que te lo pidan.
No todo el que se fue te falló. Algunos solo iban de paso.
Vas a volver a reírte con ganas. Dale tiempo al corazón.
Cuidar a alguien cansa. Deja que también te cuiden.
Si hoy amas a alguien, que se entere.
Tú también cuentas entre las personas que debes querer.
La plata va y viene. Que no se lleve tu buen humor.
Si el mes está largo, no eres el único contando monedas.
Un dólar guardado hoy es un susto menos mañana.
Con poco también se pone una mesa bonita.
Tu trabajo vale. Cóbralo sin pedir disculpas.
No te midas con el bolsillo de otro.
Date un gusto pequeño sin sentir culpa.
Las deudas se pagan de a poco, y dormir también hace falta.
Antes de comprarlo, duérmelo una noche.
Hay ricos que darían mucho por una tarde tranquila como esta.
Nadie es menos por preguntar cuánto cuesta.
Cuando la plata falta, lo primero que hay que cuidar es la cabeza.
Lo que ganaste con esfuerzo, gástalo con cariño.
Hoy no alcanza para todo. Escoge lo que importa y respira.
El que ahorra poquito también está ahorrando.
Prestar plata a un amigo cuesta doble. Piénsalo con calma.
Una mala racha del bolsillo no dice quién eres.
Tener miedo por la plata es humano. Hacer cuentas lo achica un poco.
Mira cuánto has logrado con lo poco que tenías.
Hay cosas que se pagan con tiempo. Revisa bien ese precio.
Regalar algo sencillo también es regalar.
Tu primer sueldo quizá fue chiquito, pero qué grande se sintió.
Si te fue bien hoy, celébralo aunque sea con un pan.
La gente que te quiere no te quiere por lo que gastas.
Aprender algo nuevo es de lo poco que nadie te puede quitar.
Compara precios, pero no compares vidas.
Ya saldrás de esta. Has estirado billetes más chiquitos.
Guarda algo para mañana y deja algo para hoy.
En el mercado y en la vida, pregunta antes de escoger.
Que la quincena no decida si hoy fue un buen día.
Vas a tu paso, y ese paso también llega.
Diez minutos sin apuro valen por una hora corriendo.
Lo urgente puede esperar a que termines la taza.
Nadie va atrasado en su propia vida.
Hoy también va a ser un recuerdo. Pon un poco de atención.
El café se enfría por andar pensando en mañana.
Hace un año querías algo que hoy ya tienes. Mira bien.
Deja el celular boca abajo un ratito.
Hay cosas que solo se entienden años después.
Las tardes largas de antes siguen ahí, si uno se sienta.
No corras tanto que te pierdas la parte buena.
La fruta madura cuando le toca. Tú también.
¿Cuándo fue la última vez que no hiciste nada y te gustó?
El tiempo que pasas con quien quieres nunca es tiempo perdido.
Cumplir años es haber guardado muchas mañanas.
Ayer ya hizo lo que pudo. Déjalo descansar.
Un rato para ti no se lo estás robando a nadie.
Todavía hay tiempo para eso que estás pensando.
Lo que hoy te preocupa, en cinco años quizá te dé risa.
Llegar cinco minutos tarde y tranquilo no es el fin del mundo.
Haz una cosa a la vez. El resto no se va a escapar.
Hay relojes que adelantan. Hay gente que también.
Date el lujo de caminar despacio una cuadra.
Lo bueno toma tiempo, y lo muy bueno toma siesta.
Si pudieras repetir un día cualquiera, ¿cuál sería?
Mañana trae lo suyo. Hoy ya tiene bastante.
Todo el mundo tiene prisa. Tú tienes café.
A tu edad todavía se puede. A la mía también se podía.
El rato que buscabas para descansar es este.
Hay semanas que pasan volando. Agárrate de un momento bonito.
Dale tiempo. Hasta la masa necesita reposar para crecer.
Hiciste bastante hoy, aunque la lista diga otra cosa.
El trabajo queda. Tú también tienes que quedar entero.
Quien barre bien su vereda ya mejoró la calle.
Si el jefe amaneció bravo, eso es de él.
Estudiar cansado también merece aplausos.
Un error en el trabajo se corrige. No te castigues toda la semana.
Que te salga bien algo pequeño también es salir bien.
Nadie ve todo lo que haces. Yo sí me lo imagino.
Descansa antes de que el cuerpo te obligue.
Lo que haces con cuidado se nota, aunque nadie lo diga.
Si hoy buscas trabajo, que hoy alguien vea lo que vales.
Esa nota no mide todo lo que sabes.
Pregunta cómo se hace. Los que saben también preguntaron.
Termina una cosa y date el gusto de tacharla.
Tus manos saben más de lo que cuenta tu hoja de vida.
Hay oficios humildes que sostienen ciudades enteras.
Di que no a una tarea más y mira cómo sigue girando el mundo.
Hoy trabaja con música, si te dejan.
El examen dura una hora. Lo que aprendiste se queda contigo.
Agradece al compañero que siempre te salva. Se lo merece.
Si te gusta lo que haces, cuídalo. Si no te gusta, también se puede cambiar.
Un "buen trabajo" dicho a tiempo le arregla el día a cualquiera.
Que te vaya bien en esa reunión. Entra derecho y respira.
Ningún correo merece quitarte el almuerzo.
A veces la mejor idea del día llega cuando paras.
Te costó llegar hasta aquí. No lo mires como si fuera poco.
No contestes ese mensaje con rabia. Primero un sorbo.
Apaga la computadora sin remordimiento. Mañana prende igual.
Tu esfuerzo de hoy no hace ruido, pero suma.
Trabajar para vivir. Que no se te dé la vuelta.
Llama a tu casa. Aunque sea para no decir nada.
Hay olores que te llevan de la mano a la infancia.
La receta de la abuela nunca tenía medidas, y siempre salía.
Tus papás también hicieron lo que pudieron con lo que sabían.
Pregunta hoy esa historia de familia que siempre dejas para después.
Los que ya no están se sientan a la mesa cuando los nombras.
La familia también se escoge. Mira quién te guarda puesto.
El mejor regalo para un viejo es una visita sin apuro.
¿Quién te enseñó a tomar café? Dedícale este.
Guarda una foto de un día normal. Después vale oro.
En toda familia hay uno que hace reír. Si eres tú, gracias.
Los niños se acuerdan del rato, no del juguete.
Colada morada, guaguas de pan y todos hablando a la vez. Eso era.
No siempre se puede con la familia. Quererla de lejos también vale.
Tu risa seguro la heredaste de alguien. Averigua de quién.
Lo que te decían de niño y te dolió, ya no tienes que creerlo.
Una silla vacía duele. También cuenta cuánto se quiso.
Cocina algo que cocinaban en tu casa. Vas a tener visita en la memoria.
Los hermanos pelean por el último pan y se defienden de todo el mundo.
Abraza un poco más largo hoy.
A los hijos les gusta verte contento más que verte perfecto.
Vuelve un rato al barrio donde creciste, aunque sea pensando.
Las manos de los abuelos cuentan más que los libros.
Hay consejos que uno entiende veinte años tarde. Igual sirven.
Si lejos hay alguien de los tuyos, mándale una foto de esta taza.
En casa ajena también se puede sentir uno en casa.
El niño que fuiste estaría contento de verte llegar hasta aquí.
Cuenta en voz alta una travesura vieja. Ya nadie te castiga.
Lo mejor de las reuniones pasa en la cocina.
A veces uno se escucha hablar igualito a su mamá. Ni modo.
Todo recuerdo bonito empezó siendo un día cualquiera.
Escríbele a ese amigo que siempre dice "tenemos que vernos".
Con un buen amigo hasta el silencio conversa.
Los amigos que te dicen la verdad salen baratos.
Hoy invita tú. Mañana invita la vida.
Una amistad vieja aguanta meses sin mensajes.
Está bien tener pocos amigos. Lo que importa es que lleguen.
Reírse con alguien hasta que duela la barriga cura bastante.
Si alguien te cuenta su pena, no la arregles. Escúchala.
El mejor plan del mundo: dos tazas y nada que hacer.
Hay amigos que la vida va cambiando de barrio. No es culpa de nadie.
Saluda primero. Alguien estaba esperando que lo saluden.
Quien te presta su paraguas se moja un poco por ti.
Alégrate en voz alta por lo bueno de los demás.
Un amigo es quien te conoce los defectos y vuelve a llamar.
Tal vez hoy seas la buena noticia de alguien.
Si estás solo en la mesa, la casa te acompaña.
Perdona al amigo que se olvidó de tu cumpleaños. Tú también te olvidas.
No le cuentes tu sueño a quien siempre le ve lo malo.
Hacer amigos de grande cuesta. Igual vale la pena preguntar el nombre.
La gente buena existe, y seguro ya pensaste en alguien.
Devuelve ese libro prestado. O por lo menos confiesa.
Una palabra amable no te quita nada y a otro le arregla la tarde.
El que te hizo reír hoy merece saberlo.
Hay desconocidos que te ayudan una vez y no se olvidan nunca.
Si peleaste con un amigo, que el orgullo no se quede con el puesto.
Conversar con un café al frente ahorra muchos malentendidos.
Elige gente con la que puedas estar despeinado.
Mira a tu alrededor: a alguien le haces bien solo con llegar.
Cuando no sepas qué decirle a un amigo, dile "aquí estoy".
La próxima vez trae a alguien. La mesa alcanza.
Siéntate derecho, afloja los hombros y toma un sorbo.
Comer con calma también es quererse.
El pan de Ambato y un café han resuelto más de una pena.
Descansar no se gana. Se necesita.
Primero la taza, después el mundo.
Hoy almuerza sentado, no parado ni corriendo.
La siesta de quince minutos merece un monumento.
Sóplale al café y de paso sóplale a las preocupaciones.
Mira por la ventana un rato. La vida también pasa por ahí.
Que nada te apure mientras algo esté caliente.
Dormir bien arregla la mitad de las cosas y hace ver más chica la otra mitad.
El mejor asiento es el que te toca cuando estás cansado.
Un domingo sin planes también es un buen domingo.
Hay días de caminar y días de cobija.
Cierra los ojos tres segundos y huele el café. Ya estás aquí.
Una sopa caliente nunca le ha caído mal a la tristeza.
Hoy sírvete en la taza bonita. ¿Para cuándo la guardas?
Deja un pedacito de tarde sin llenar.
El frío de la mañana hace que la taza sepa mejor.
Repite, si te gustó. La vida a veces ofrece segunda porción.
No te saltes el desayuno, que después andas peleando con todos.
Si hoy no quieres hablar, la taza guarda el secreto.
Haz una pausa de verdad, de esas sin pantalla.
Un pan partido en dos sabe mejor.
Suelta los hombros. Los tenías arriba, ¿verdad?
El descanso también se pone en la agenda.
Camina un poco después de comer y saluda a los perros.
Llegaste a tiempo para lo importante: sentarte.
Lo caliente, despacio. Aplica para el café y para las discusiones.
Que esta sea la parte tranquila de tu día.
Te he visto salir adelante con menos.
Eres más paciente de lo que crees. Mira todo lo que has esperado.
No tienes que caerle bien a todo el mundo.
Cambiar de opinión es señal de que sigues aprendiendo.
Hoy háblate bonito, aunque te dé risa.
Lo que a ti te sale fácil, a otro le parece magia.
Tu forma rara de hacer las cosas también funciona.
No te achiques para caber en ninguna parte.
Acepta el cumplido. Di gracias y ya.
Te equivocaste, lo arreglaste y seguiste. Así se hace.
Hay valentía en levantarse los lunes.
Nadie tiene la vida tan resuelta como parece en las fotos.
Está bien no saber todavía qué quieres.
Tú también le has alegrado el día a alguien sin darte cuenta.
Ser buena gente cansa a veces, pero no lo dejes.
Mereces las cosas buenas que te pasan.
No te disculpes por ocupar tu lugar.
Eso que te da vergüenza a casi nadie le importa. Disfruta.
Si dudas de ti, pregúntale a quien te quiere.
Ya no eres el que cometió ese error.
Una cosa que hiciste bien esta semana: piénsala ahora.
Tu historia tiene partes duras, y tú las caminaste.
Decir "hasta aquí" también es cuidarse.
Puedes ser fuerte y pedir un abrazo.
Te falta camino, sí. También mira el que ya hiciste.
Nadie puede hacer de ti mejor que tú, ni con práctica.
La próxima vez que te compares, compárate con el que eras.
No le debes a nadie una sonrisa todos los días.
Confía un poco más en esa corazonada.
Estoy orgulloso de ti, por si nadie te lo ha dicho hoy.
Encontraste dónde sentarte y hay café. El día va bien.
Hoy fíjate en algo bonito camino a casa. Siempre hay.
Un perro moviendo la cola también es una buena noticia.
Las hormigas no tienen reuniones y mira todo lo que hacen.
Hay canciones que te arreglan la tarde en tres minutos.
Encontrar un billete en un pantalón viejo es prueba de que todo mejora.
Huele la lluvia antes de quejarte de ella.
Si hoy el semáforo te tocó en verde, agradécelo.
Las flores de Ambato no preguntan qué día es para abrirse.
Ríete de ti mismo. Material no te falta.
Hoy vale combinar mal las medias.
El sol de la mañana es gratis. Agarra un poco.
Una fruta en su punto es un regalo con cáscara.
Hay días que se salvan por un chiste malo.
Baila en la cocina. El arroz no cuenta nada.
El cielo de hoy no se repite. Échale una mirada.
Regar una planta también es tener a alguien esperándote.
Escribe algo a mano hoy, aunque sea la lista del mercado.
Que no se te pase la risa de los que tienes cerca.
Un "buenos días" con ganas se contagia.
Si se te quemó el pan, raspa y sigue.
Hoy guarda el ticket, la hoja o la foto. Así empiezan los recuerdos.
Silba un poco. Hace falta gente que silbe.
La primera cucharada de helado no conoce problemas.
Hay belleza en la ropa seca justo antes de que llueva.
Lee una página de algo. Una ya es leer.
El que canta desafinado también canta.
Un cuarto ordenado no arregla la vida, pero ayuda a encontrar las llaves.
Hoy cuenta tres cosas buenas. Esta taza puede ser una.
Si te gusta la espuma, empieza por la espuma.
Si no sabes qué decidir, no decidas con hambre.
Se puede volver atrás. Casi todos los caminos tienen retorno.
Los cambios dan vértigo hasta cuando son buenos.
A veces lo correcto y lo fácil no viajan juntos.
Suelta lo que ya no te queda, como los zapatos de niño.
Pregúntate qué le dirías a un amigo en tu lugar.
Elegir una cosa es despedirse de otra. Es normal que duela.
No todo lo que se acaba salió mal.
Si algo te quita el sueño cada noche, merece una conversación.
Mudarse, cambiar, irse: todo asusta la primera semana.
Cuando no veas el camino, busca solo la siguiente piedra.
Las decisiones grandes se toman mejor sentado.
Ya sabes la respuesta. Te falta creerte.
Una puerta cerrada también te ahorra vueltas.
Hoy decide una cosa pequeña y cúmplela.
Nada te obliga a ser el mismo de hace diez años.
Está permitido arrepentirse y corregir.
Escucha consejos y después escúchate.
Lo nuevo se siente grande porque todavía no lo has caminado.
Hay despedidas que con los años uno agradece.
Si te pierdes, pregunta. En la vida y en el centro.
Lo que hoy parece un desvío quizá sea el camino.
No contestes hoy lo que puedes contestar mejor mañana.
Cambiar un poquito también es cambiar.
La vida se mueve como el café: primero el remolino, después la calma.
Deja algo sin resolver esta noche. Seguirá ahí, y tú más descansado.
Si dijiste que sí por pena, todavía puedes conversarlo.
Uno también crece cuando nadie lo está mirando.
Salga como salga, lo intentaste tú.
Pase lo que pase hoy, mañana hay otra taza.$t$, E'\n') with ordinality as x(l, n) where btrim(l) <> '' order by n;

-- las 12 de ejemplo salen: se borran, o se pausan si algún cliente ya las tiene en su diario
update aj.frases set activa = false where id in (select id from viejas);
delete from aj.frases where id in (select id from viejas) and id not in (select frase_id from aj.frases_reveladas);

-- sorteo: al azar entre las que esa persona aún no ha recibido; al terminar todas, vuelve a empezar
do $$ declare def text := pg_get_functiondef('aj.rutas_cliente(text,jsonb,text)'::regprocedure); a text := $a$    select * into f from aj.frases where activa and id not in (
      select frase_id from aj.frases_reveladas where cliente_id = c.id order by fecha desc limit least(10, n - 1)) order by random() limit 1;$a$; begin
  if position(a in def) = 0 then raise exception 'no coincide'; end if;
  execute replace(def, a, $b$    select x.* into f from aj.frases x
      left join (select frase_id, count(*) veces, max(fecha) ultima from aj.frases_reveladas where cliente_id = c.id group by frase_id) k on k.frase_id = x.id
      where x.activa order by coalesce(k.veces, 0), (k.ultima is not null and aj.ms(k.ultima) = (b->>'fecha')::bigint), random() limit 1;$b$);
end $$;