import "./styles/Work.css";
import WorkImage from "./WorkImage";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

const projects = [
  {
    title: "ToneFit",
    category: "AI Personal Stylist & Skin-Tone Analyzer",
    tools: "React, TypeScript, ToneNet V13, AI Stylist, Wardrobe Closet",
    image: "/images/tonefit.png",
    video: "tonefit.webm",
    link: "https://web-sepia-sigma-17.vercel.app",
  },
  {
    title: "ImmuTrack",
    category: "Vaccine Scheduler & Alerts",
    tools: "Node.js, Express.js, MongoDB Atlas, JWT, Google Calendar API",
    image: "/images/immutrack.png",
    video: "immutrack.webm",
    link: "https://vaccinationscheduler.onrender.com",
  },
  {
    title: "Campus Connect",
    category: "Full-Stack Reporting System",
    tools: "Node.js, Express.js, Firebase Firestore, bcryptjs, REST APIs",
    image: "/images/campus-connect.png",
    video: "campus-connect.webm",
    link: "https://401-capstone-project.vercel.app",
  },
  {
    title: "ToneFitV1",
    category: "AI Personal Color & Fashion App",
    tools: "Flutter, Riverpod, TensorFlow Lite (MobileNetV3), Supabase, Gemini & Groq APIs",
    image: "/images/tonefit.png",
    link: "https://web-sepia-sigma-17.vercel.app",
  },
];

const Work = () => {
  useGSAP(() => {
  let translateX: number = 0;

    function setTranslateX() {
      const box = document.getElementsByClassName("work-box");
      const container = document.querySelector(".work-container");
      if (!box.length || !container || !box[0].parentElement) return;
      const rectLeft = container.getBoundingClientRect().left;
      const rect = box[0].getBoundingClientRect();
      const parentWidth = box[0].parentElement.getBoundingClientRect().width;
      let padding: number =
        parseInt(window.getComputedStyle(box[0]).padding) / 2;
      translateX = Math.max(
        0,
        rect.width * box.length - (rectLeft + parentWidth) + padding
      );
    }

    setTranslateX();

    let timeline: gsap.core.Timeline | null = null;
    if (translateX > 0) {
      timeline = gsap.timeline({
        scrollTrigger: {
          trigger: ".work-section",
          start: "top top",
          end: () => `+=${translateX}`,
          scrub: true,
          pin: true,
          pinSpacing: true,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onRefresh: () => setTranslateX(),
          id: "work",
        },
      });

      timeline.to(".work-flex", {
        x: () => -translateX,
        ease: "none",
      });
    }

    const refreshTimer = window.setTimeout(() => {
      setTranslateX();
      ScrollTrigger.refresh();
    }, 800);

    const onResize = () => {
      setTranslateX();
      ScrollTrigger.refresh();
    };
    window.addEventListener("resize", onResize);

    // Clean up (optional, good practice)
    return () => {
      window.clearTimeout(refreshTimer);
      window.removeEventListener("resize", onResize);
      timeline?.kill();
      ScrollTrigger.getById("work")?.kill();
    };
}, []);
  return (
    <div className="work-section" id="work">
      <div className="work-container section-container">
        <h2>
          My <span>Work</span>
        </h2>
        <div className="work-flex">
          {projects.map((project, index) => (
            <div className="work-box" key={project.title}>
              <div className="work-info">
                <div className="work-title">
                  <h3>0{index + 1}</h3>

                  <div>
                    <h4>{project.title}</h4>
                    <p>{project.category}</p>
                  </div>
                </div>
                <h4>Tools and features</h4>
                <p>{project.tools}</p>
              </div>
              <WorkImage
                image={project.image}
                video={project.video}
                alt={project.title}
                link={project.link}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Work;
