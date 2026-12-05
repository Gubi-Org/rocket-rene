// rs_main.cpp: laesst ein Szenario durch RocketSim laufen (MIT, github.com/ZealanL/RocketSim) und schreibt den Zustand je Tick.
// Nur Messwerkzeug fuer tools/rsvergleich/vergleich.mjs, kein Teil des Spiels. Keine Spieldateien von Rocket League noetig:
// Arena = THE_VOID (leer) + eigene Boden-/Wandflaeche + eigenes Rampen-Netz (Viertelkreis wie in js/sdf.js).
//
// Achsen-Konvention: Datei und Ausgabe nutzen die Konvention UNSERER Physik (js/physics.js), die Umrechnung steckt nur hier:
//   unser Weltpunkt (x, y hoch, z)  =  RocketSim (x, z, y hoch)         (Positionen/Tempo in uu = Rocket-League-Einheiten)
//   unsere Winkelgeschwindigkeit    = -(wx, wz, wy)                     (Spiegelung der Welt kehrt Drehvektoren um)
//   Ausrichtung: Vorwaerts- und Oben-Vektor werden wie Punkte abgebildet; links = Oben x Vorwaerts (unser lokales +x)
//   Eingaben: unser Nicken > 0 (Nase runter) = RocketSim Pitch < 0; Lenken gilt auch als Yaw; slide = handbrake.
//
// Eingabedatei (Text, # = Kommentar):
//   geom floor|wall            floor: nur Boden (z=0). wall: Boden + Seitenwand bei unserem x=+4096 uu mit Viertelkreis-Rampe
//   ramp <radius_uu> <segmente> Rampenradius (Standard 256) und Zahl der Facetten (Standard 64)
//   wallx <uu>                 Lage der Wand (Standard 4096)
//   boost <0..100>
//   state px py pz vx vy vz wx wy wz fx fy fz ux uy uz hasJumped    (unsere Konvention, uu)
//   ticks N
//   danach N Zeilen: throttle steer pitch roll boost slide jump      (je Tick, Eingaben in unserer Konvention)
// Ausgabe (stdout): je Zeile  tick px py pz vx vy vz wx wy wz fx fy fz ux uy uz boost onGround wheels
//   Zeile 0 = Startzustand, danach der Zustand nach jedem Tick (120 Hz).
#include "RocketSim.h"
#include "Sim/Arena/Arena.h"
#include "../../libsrc/bullet3-3.24/BulletCollision/CollisionDispatch/btInternalEdgeUtility.h"
#include "../../libsrc/bullet3-3.24/BulletCollision/CollisionShapes/btTriangleMesh.h"
#include <cstdio>
#include <cmath>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

using namespace RocketSim;

// Diagnose: Umgebungsvariable RS_TRACE=1 gibt je Kontaktpunkt (Auto/Welt) Tick, Abstand, Normale, Restitution und Annaeherung auf stderr aus
static ContactAddedCallback g_origCb = nullptr;
static int g_tick = 0;
static bool traceCb(btManifoldPoint& cp, const btCollisionObjectWrapper* a, int pa, int ia, const btCollisionObjectWrapper* b, int pb, int ib) {
	bool r = g_origCb(cp, a, pa, ia, b, pb, ib);
	const btRigidBody* rb = btRigidBody::upcast(a->getCollisionObject()); if (!rb || rb->getInvMass() == 0) rb = btRigidBody::upcast(b->getCollisionObject());
	if (rb) {
		btVector3 v = rb->getLinearVelocity(), w = rb->getAngularVelocity();
		fprintf(stderr, "tick %d dist %.4f nrm %.2f %.2f %.2f rest %.2f fric %.2f life %d appl %.3f vN %.3f pB %.3f %.3f %.3f\n", g_tick, cp.getDistance() * BT_TO_UU, cp.m_normalWorldOnB.x(), cp.m_normalWorldOnB.y(), cp.m_normalWorldOnB.z(),
			cp.m_combinedRestitution, cp.m_combinedFriction, cp.getLifeTime(), cp.m_appliedImpulse, cp.m_normalWorldOnB.dot(v) * BT_TO_UU, cp.m_positionWorldOnB.x() * BT_TO_UU, cp.m_positionWorldOnB.y() * BT_TO_UU, cp.m_positionWorldOnB.z() * BT_TO_UU);
	}
	return r;
}

struct Tick { float throttle, steer, pitch, roll; bool boost, slide, jump; };

static Vec toRS(float x, float y, float z) { return Vec(x, z, y); }   // unser (x, y hoch, z) -> RS (x, y, z hoch)

int main(int argc, char** argv) {
	if (argc < 2) { fprintf(stderr, "Aufruf: rs_main <szenario.txt>\n"); return 2; }
	std::ifstream in(argv[1]);
	if (!in) { fprintf(stderr, "Datei nicht lesbar: %s\n", argv[1]); return 2; }

	std::string geom = "floor";
	float rampR = 256, wallX = 4096, boost = 100;
	int rampSeg = 64, nTicks = 0, hasJumped = 0, hasFlipped = 0, hasBall = 0;
	float ballP[3] = {};
	float s[15] = {};
	std::vector<Tick> ticks;
	std::string line;
	while (std::getline(in, line)) {
		if (line.empty() || line[0] == '#') continue;
		std::istringstream ls(line);
		std::string key; ls >> key;
		if (key == "geom") ls >> geom;
		else if (key == "ramp") ls >> rampR >> rampSeg;
		else if (key == "wallx") ls >> wallX;
		else if (key == "boost") ls >> boost;
		else if (key == "ball") { ls >> ballP[0] >> ballP[1] >> ballP[2]; hasBall = 1; }   // Ball ruhig festgehalten (unsere Koordinaten, uu), Flip-Reset-Pruefung
		else if (key == "hasflipped") ls >> hasFlipped;
		else if (key == "state") { for (int i = 0; i < 15; i++) ls >> s[i]; ls >> hasJumped; }
		else if (key == "ticks") {
			ls >> nTicks;
			for (int i = 0; i < nTicks; i++) {
				Tick t; int b, sl, j;
				in >> t.throttle >> t.steer >> t.pitch >> t.roll >> b >> sl >> j;
				t.boost = b; t.slide = sl; t.jump = j;
				ticks.push_back(t);
			}
		}
	}

	// Ohne Spiel-Meshes: leerer Ordner geht
	RocketSim::Init("rs_no_meshes", true);
	Arena* arena = Arena::Create(GameMode::THE_VOID, ArenaConfig{}, 120);

	// Boden (wie Arena.cpp: Ebene bei z = 0, Normale hoch)
	{
		auto plane = new btStaticPlaneShape(btVector3(0, 0, 1), 0);
		arena->_worldCollisionPlaneShapes.push_back(plane);
		arena->_AddStaticCollisionShape(plane, Vec(0, 0, 0) * UU_TO_BT);
	}
	if (geom == "wall") {
		// Wandebene bei x = wallX, Normale nach innen (-x)
		auto plane = new btStaticPlaneShape(btVector3(-1, 0, 0), 0);
		arena->_worldCollisionPlaneShapes.push_back(plane);
		arena->_AddStaticCollisionShape(plane, Vec(wallX, 0, 0) * UU_TO_BT);
		// Rampe: Viertelkreis, Mitte (wallX - R, z = R), von (wallX - R, 0) bis (wallX, R), laenglich entlang RS-y (unser z)
		btTriangleMesh* tm = new btTriangleMesh();
		const float L = 12000.f;                               // Laenge entlang y (uu), weit ueber das Fahrfeld hinaus
		auto pt = [&](int i, float y) {
			float a = 1.57079632679f * i / rampSeg;         // 0 = Boden-Tangente, 90 Grad = Wand-Tangente
			float x = wallX - rampR + rampR * sinf(a), z = rampR - rampR * cosf(a);
			return btVector3(x, y, z) * UU_TO_BT;
		};
		for (int i = 0; i < rampSeg; i++) {
			btVector3 a0 = pt(i, -L), a1 = pt(i + 1, -L), b0 = pt(i, L), b1 = pt(i + 1, L);
			tm->addTriangle(a0, a1, b1);
			tm->addTriangle(a0, b1, b0);
		}
		auto mesh = new btBvhTriangleMeshShape(tm, true);
		auto infoMap = new btTriangleInfoMap();                // wie RocketSim::Init: glatte Kanten zwischen Facetten
		btGenerateInternalEdgeInfo(mesh, infoMap);
		mesh->setTriangleInfoMap(infoMap);
		arena->_worldCollisionBvhShapes.push_back(mesh);
		arena->_AddStaticCollisionShape(mesh, btVector3(0, 0, 0));
	}
	for (auto* rb : arena->_worldCollisionRBs) {               // Werte wie Arena-Konstruktor
		rb->setRestitution(RLConst::ARENA_COLLISION_BASE_RESTITUTION);
		rb->setFriction(RLConst::ARENA_COLLISION_BASE_FRICTION);
		rb->setRollingFriction(0.f);
	}

	if (getenv("RS_TRACE")) { g_origCb = gContactAddedCallback; gContactAddedCallback = &traceCb; }
	// Ball weit weg parken (Arena legt immer einen an)
	{ BallState bs; bs.pos = Vec(-40000, -40000, 40000); arena->ball->SetState(bs); }

	Car* car = arena->AddCar(Team::BLUE);
	CarState st;
	st.pos = toRS(s[0], s[1], s[2]);
	st.vel = toRS(s[3], s[4], s[5]);
	st.angVel = toRS(-s[6], -s[7], -s[8]);                      // unser w = -(wx, wz, wy) -> RS w = -(w_x, w_z, w_y) (Abbildung ist eine Selbstumkehr)
	Vec f = toRS(s[9], s[10], s[11]), u = toRS(s[12], s[13], s[14]);
	// links = Oben x Vorwaerts (unser lokales +x); rechts(RS) = abgebildetes "rechts" = -links
	float lx = s[13] * s[11] - s[14] * s[10], ly = s[14] * s[9] - s[12] * s[11], lz = s[12] * s[10] - s[13] * s[9];
	Vec r = toRS(-lx, -ly, -lz);
	st.rotMat = RotMat(f, r, u);
	st.boost = boost;
	st.hasJumped = hasJumped != 0;
	st.hasFlipped = hasFlipped != 0;
	car->SetState(st);

	auto dump = [&](int tick) {
		CarState c = car->GetState();
		// RS (x, y, z hoch) -> unser (x, hoch, z)
		auto o = [](const Vec& v) { return Vec(v.x, v.z, v.y); };
		Vec p = o(c.pos), v = o(c.vel), w = o(c.angVel), fw = o(c.rotMat.forward), up = o(c.rotMat.up);
		printf("%d %.5f %.5f %.5f %.4f %.4f %.4f %.6f %.6f %.6f %.7f %.7f %.7f %.7f %.7f %.7f %.3f %d %d\n", tick,
			p.x, p.y, p.z, v.x, v.y, v.z, -w.x, -w.y, -w.z, fw.x, fw.y, fw.z, up.x, up.y, up.z,
			c.boost, c.isOnGround ? 1 : 0,
			(int)c.wheelsWithContact[0] + c.wheelsWithContact[1] + c.wheelsWithContact[2] + c.wheelsWithContact[3]);
	};
	dump(0);
	for (int i = 0; i < nTicks; i++) {
		const Tick& t = ticks[i];
		CarControls cc;
		cc.throttle = t.throttle;
		cc.steer = t.steer;
		cc.yaw = t.steer;                                       // gleicher Stick: Lenken am Boden = Gieren in der Luft
		cc.pitch = -t.pitch;                                    // unser Nicken > 0 = Nase runter, RS Pitch > 0 = Nase hoch
		cc.roll = t.roll;
		cc.boost = t.boost; cc.handbrake = t.slide; cc.jump = t.jump;
		car->controls = cc;
		g_tick = i + 1;
		if (hasBall) { BallState bs; bs.pos = toRS(ballP[0], ballP[1], ballP[2]); arena->ball->SetState(bs); }   // jeden Tick zurueck auf den Platz, ohne Geschwindigkeit
		arena->Step(1);
		dump(i + 1);
		if (hasBall) { CarState c = car->GetState(); fprintf(stderr, "BALLTICK %d wheels %d onGround %d hasFlipped %d hasDoubleJumped %d airTime %.4f\n", i + 1, (int)c.wheelsWithContact[0] + c.wheelsWithContact[1] + c.wheelsWithContact[2] + c.wheelsWithContact[3], c.isOnGround ? 1 : 0, c.hasFlipped ? 1 : 0, c.hasDoubleJumped ? 1 : 0, c.airTime); }
	}
	fflush(stdout);
	return 0;
}
