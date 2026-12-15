import "./styles/Career.css";

const Career = () => {
  return (
    <div className="career-section section-container">
      <div className="career-container">
        <h2>
          My career <span>&</span>
          <br /> experience
        </h2>
        <div className="career-info">
          <div className="career-timeline">
            <div className="career-dot"></div>
          </div>
          <div className="career-info-box">
            <div className="career-info-in">
              <div className="career-role">
                <h4>MPC (98.2%)</h4>
                <h5>Sri Srinivasa Junior College</h5>
              </div>
              <h3>2024</h3>
            </div>
            <p>
              Completed higher secondary education with 98.2%, building strong
              analytical and mathematical foundations for computer science.
            </p>
          </div>
          <div className="career-info-box">
            <div className="career-info-in">
              <div className="career-role">
                <h4>B.Tech, Computer Science (9.4 CGPA)</h4>
                <h5>Vishnu Institute of Technology, Bhimavaram</h5>
              </div>
              <h3>2024–28</h3>
            </div>
            <p>
              Mastered OS, DBMS, and OOP, solved 110+ DSA problems on LeetCode,
              and independently deployed multiple full-stack production apps.
            </p>
          </div>
          <div className="career-info-box">
            <div className="career-info-in">
              <div className="career-role">
                <h4>AI-ML Virtual Intern &amp; Full-Stack Builder</h4>
                <h5>AICTE EduSkills (Google for Developers) &amp; GitHub</h5>
              </div>
              <h3>NOW</h3>
            </div>
            <p>
              Completed Google-supported AI-ML Virtual Internship and Infosys
              Springboard AI/NLP, while shipping Campus Connect and ImmuTrack.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Career;
