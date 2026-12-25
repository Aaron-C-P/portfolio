import Skills from "@/pages/Skills";
import Resume from "@/pages/Resume";
import Feed from "@/pages/Feed";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "@/components/studio/Layout";
import { usePageTitle } from "@/components/studio/parts";
import Home from "@/pages/Home";
import Work from "@/pages/Work";
import CaseStudy from "@/pages/CaseStudy";
import Journey from "@/pages/Journey";
import Services from "@/pages/Services";
import About from "@/pages/About";
import Writing from "@/pages/Writing";
import ITGuide from "@/pages/ITGuide";
import Contact from "@/pages/Contact";
import Ask from "@/pages/Ask";
import AssignmentHelp from "@/pages/AssignmentHelp";
import Card from "@/pages/Card";
import Pay from "@/pages/Pay";
import Book from "@/pages/Book";
import Read from "@/pages/Read";
import Ad from "@/pages/Ad";
import Intro from "@/pages/Intro";
import ResumeStudio from "@/pages/ResumeStudio";
import Webber from "@/pages/Webber";
import Admin from "@/pages/Admin";

const NotFound = () => {
  usePageTitle("Page not found");
  return (
    <div className="mx-auto max-w-xl px-5 pb-32 pt-44 text-center">
      <h1 className="text-5xl font-extrabold">Lost?</h1>
      <p className="mt-4 text-soft">That page does not exist.</p>
      <Link to="/" className="btn-primary mt-8">
        Back to the start
      </Link>
    </div>
  );
};

const App = () => (
  <BrowserRouter>
    <Routes>
      <Route path="/read" element={<Read />} />
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/work" element={<Work />} />
        <Route path="/work/:slug" element={<CaseStudy />} />
        <Route path="/journey" element={<Journey />} />
        <Route path="/services" element={<Services />} />
        <Route path="/about" element={<About />} />
        <Route path="/writing" element={<Writing />} />
        <Route path="/writing/it-guide" element={<ITGuide />} />
        <Route path="/feed" element={<Feed />} />
        <Route path="/resume" element={<Resume />} />
        <Route path="/skills" element={<Skills />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/ask" element={<Ask />} />
        <Route path="/assignment-help" element={<AssignmentHelp />} />
        <Route path="/intro" element={<Intro />} />
        <Route path="/resume-builder" element={<ResumeStudio />} />
        <Route path="/webber" element={<Webber />} />
        <Route path="/watch" element={<Ad />} />
        <Route path="/book" element={<Book />} />
        <Route path="/pay" element={<Pay />} />
        <Route path="/card" element={<Card />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/work/siteforge" element={<Navigate to="/work/the-webber" replace />} />
        <Route path="/tutor" element={<Navigate to="/assignment-help" replace />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  </BrowserRouter>
);

export default App;
