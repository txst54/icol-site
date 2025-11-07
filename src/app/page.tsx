"use client";

import {Spotlight} from "@/components/ui/spotlight";
import ShinyText from "@/components/ShinyText";
import {Button} from "@/components/ui/button";
import ImageGrid from "@/components/ImageGrid";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion"
import React from "react";

const images = [
  "/assets/colleges/ut.png",
  "/assets/colleges/stanford.png",
  "/assets/colleges/nus.png",
  "/assets/colleges/ku.png",
  "/assets/colleges/ustc.png",
  "/assets/colleges/imperial.png"
]

const timelineEvents = [
  { date: "December 15", title: "Contest Starts", description: "Submissions open for all competitors" },
  { date: "January 30", title: "Contest Ends", description: "Final deadline for submissions" },
  { date: "February 1 - 15", title: "Judging Period", description: "Expert judges review all submissions" },
  { date: "February 16", title: "Results Announced", description: "Winners revealed" },
  { date: "March", title: "Exhibition", description: "Winners' work exhibited globally" },
]

const faqItems = [
  {
    question: "Who can participate?",
    answer:
      "The competition is open to all collegiate and university students worldwide. Both beginner and advanced participants are welcome!",
  },
  {
    question: "What are the rules?",
    answer:
      "The rules are simple: one sheet of paper, no cuts. You can fold, crease, and shape the paper in any way you'd like. What you create is entirely up to your imagination.",
  },
  {
    question: "How do I submit my entry?",
    answer:
      "Submissions can be made through our online portal. You'll need to provide photos of your origami work from multiple angles along with a brief description.",
  },
  {
    question: "Are there entry fees?",
    answer:
      "No, participation in the International Collegiate Origami League competition is completely free for all students.",
  },
  {
    question: "What are the prizes?",
    answer:
      "Winners receive recognition, exhibition opportunities, and prizes. All finalists' work will be featured in the global exhibition.",
  },
  {
    question: "What's the difference between beginner and advanced tracks?",
    answer:
      "The beginner track is for students new to origami or less experienced, while the advanced track is for those with significant origami experience. Judging criteria may differ between tracks.",
  },
]

export default function Home() {
  return (
    <div>
      <div className="absolute inset-0 overflow-hidden bg-black">
        <div className="absolute w-screen h-screen z-10 bg-gradient-to-br from-black/70 via-yellow-800/30 to-white/0"></div>
        <video
          className="h-full w-full object-cover opacity-70"
          autoPlay
          loop
          muted
          playsInline
        >
          <source src="/assets/shrine1.mp4" type="video/mp4" />
        </video>
      </div>

        <Spotlight
          className="absolute z-10 -top-40 left-0 md:-top-20 md:left-60"
          fill="white"
        />
      <div className="h-screen w-screen relative">
        <div className="absolute inset-0 z-20 flex flex-col items-center h-screen w-screen justify-start">
            <div className="max-w-7xl h-4/5 pt-64">
              <div className="w-1/2 justify-start">
                <h1 className="text-7xl font-bold uppercase tracking-tight text-white">
                  The Modern Origami Competition.
                </h1>
                <ShinyText
                  text="The rules are simple. One sheet of paper, no cuts. What can you create?"
                  disabled={false}
                  speed={3}
                  className='mt-4 max-w-lg text-neutral-300 text-lg'
                />
                <div className="pt-8">
                  <Button variant="outline" className="cursor-pointer hover:-translate-y-0.5 transition duration-200 ">Start Folding</Button>
                </div>
              </div>
            </div>
        </div>
      </div>
        <div className="h-screen w-screen bg-white flex flex-col items-center">
          <div className="max-w-7xl text-center pb-12 pt-16">
            <h2 className="text-2xl font-bold">Hosted by the International Collegiate Origami League</h2>
            <p className="text-2xl font-bold text-gray-500">Unprecedented worldwide collaboration between top universities.</p>
          </div>
          <ImageGrid images={images} />

          <div className="w-full bg-gray-50 py-50 flex flex-col items-center">
            <div className="max-w-7xl w-full px-6">
              <h2 className="text-4xl font-bold text-center mb-4">Compete at Your Level</h2>
              <p className="text-center text-gray-600 mb-12">
                Whether you're just starting your origami journey or a seasoned master, there's a track for you.
              </p>

              <div className="grid md:grid-cols-2 gap-8">
                <Card className="border-1 border-gray-100 hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <CardTitle className="text-2xl text-gray-600">Beginner Track</CardTitle>
                    <CardDescription>Perfect for those just getting started</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p>
                      New to origami? This track is designed for students exploring folding techniques for the first time.
                    </p>
                    <ul className="space-y-2 text-sm">
                      <li className="flex items-start gap-2">
                        <span className="text-blue-600 font-bold">•</span>
                        <span>Learn fundamental folding techniques</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-blue-600 font-bold">•</span>
                        <span>Create impressive designs with basic methods</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-blue-600 font-bold">•</span>
                        <span>Connect with other newcomers to origami</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-blue-600 font-bold">•</span>
                        <span>Receive constructive feedback from judges</span>
                      </li>
                    </ul>
                  </CardContent>
                </Card>

                <Card className="border-1 border-gray-100 hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <CardTitle className="text-2xl text-gray-600">Advanced Track</CardTitle>
                    <CardDescription>For experienced folders pushing boundaries</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p>
                      Have significant origami experience? Challenge yourself with our advanced track featuring complex
                      criteria and fierce competition.
                    </p>
                    <ul className="space-y-2 text-sm">
                      <li className="flex items-start gap-2">
                        <span className="text-amber-600 font-bold">•</span>
                        <span>Showcase advanced technical skills</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-amber-600 font-bold">•</span>
                        <span>Compete against top-tier international artists</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-amber-600 font-bold">•</span>
                        <span>Display innovative and unique designs</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-amber-600 font-bold">•</span>
                        <span>Gain recognition and exhibition opportunities</span>
                      </li>
                    </ul>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </div>

      <div className="w-full bg-gradient-to-b from-gray-200 to-white pt-86 pb-50 flex flex-col items-center">
        <div className="max-w-7xl w-full px-6">
          <h2 className="text-4xl font-bold text-center mb-4">Competition Timeline</h2>
          <p className="text-center text-gray-600 mb-12">Important dates for the 2024-2025 Origami Competition</p>

          <div className="space-y-6">
            {timelineEvents.map((event, index) => (
              <div key={index} className="flex gap-6 items-start">
                <div className="flex flex-col items-center">
                  <div className="w-4 h-4 rounded-full bg-red-600 mt-2"></div>
                  {index < timelineEvents.length - 1 && <div className="w-0.5 h-24 bg-red-200 my-2"></div>}
                </div>
                <div className="pt-1 pb-6 flex-1">
                  <p className="text-sm font-semibold text-red-600">{event.date}</p>
                  <h3 className="text-xl font-bold text-gray-900 mt-1">{event.title}</h3>
                  <p className="text-gray-600 mt-2">{event.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="w-full bg-gradient-to-b from-gray-200 to-white py-32 flex flex-col items-center">
        <div className="max-w-3xl w-full px-6">
          <h2 className="text-4xl font-bold text-center mb-4">Frequently Asked Questions</h2>
          <p className="text-center text-gray-600 mb-12">Everything you need to know about the competition</p>

          <Accordion type="single" collapsible className="w-full">
            {faqItems.map((item, index) => (
              <AccordionItem key={index} value={`item-${index}`}>
                <AccordionTrigger className="text-left font-semibold hover:text-blue-600">
                  {item.question}
                </AccordionTrigger>
                <AccordionContent className="text-gray-600">{item.answer}</AccordionContent>
              </AccordionItem>
            ) as React.ReactNode)}
          </Accordion>
        </div>
      </div>
    </div>
  );
}
